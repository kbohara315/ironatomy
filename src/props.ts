import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { locate, type solve } from './solver.ts'
import type { LinePoint, Material, PropKinds, Prop, Rig, Vec3 } from './types.ts'

type Held = Extract<LinePoint, { id: string }>

// Gym equipment for choreographed clips. Sizes are in metres and lengths run along local x.
const metal = (color: number,roughness=.45,metalness=.35) => new T.MeshStandardMaterial({ color, roughness, metalness })
// Light enough to show on the dark stage as well.
const materials = {
  steel: metal(0xb4b8bf,.34,.5), iron: metal(0x62666f,.6), frame: metal(0x7b818b,.55),
  pad: metal(0x5d616c,.8,0), wood: metal(0xb59a78,.85,0), rope: metal(0x77706a,.95,0),
  band: metal(0x2f7f86,.6,0), cable: metal(0x747881,.6),
}
const geometries = new Map<string, { value: T.BufferGeometry, refs: number }>()
const geometry = (key: string, create: () => T.BufferGeometry) => {
  let entry = geometries.get(key)
  if (!entry) geometries.set(key,entry = { value:create(), refs:0 })
  entry.refs++
  return entry.value
}
const shape = (type: string, args: number[], create: () => T.BufferGeometry) => geometry(type+JSON.stringify(args),create)
const part = (geometry: T.BufferGeometry,material: Material,x=0,y=0,z=0) => {
  const mesh = new T.Mesh(geometry,materials[material])
  mesh.position.set(x,y,z)
  return mesh
}
const box = (w: number,h: number,d: number,material: Material='frame',x?: number,y?: number,z?: number) => part(shape('box',[w,h,d],() => new T.BoxGeometry(w,h,d)),material,x,y,z)
const pad = (w: number,h: number,d: number,x?: number,y?: number,z?: number) => part(shape('pad',[w,h,d],() => new RoundedBoxGeometry(w,h,d,3,Math.min(w,h,d)*.38)),'pad',x,y,z)
const rod = (length: number,r: number,material: Material='steel',x?: number,y?: number,z?: number) => {
  return part(shape('rod',[length,r],() => new T.CylinderGeometry(r,r,length,20).rotateZ(Math.PI/2)),material,x,y,z)
}
const up = new T.Vector3(0,1,0)
function span(mesh: T.Object3D, from: T.Vector3, to: T.Vector3) {
  mesh.position.copy(from).lerp(to,.5)
  const along = to.clone().sub(from)
  mesh.scale.set(1,Math.max(1e-4,along.length()),1)
  mesh.quaternion.setFromUnitVectors(up,along.normalize())
}
const between = (from: Vec3,to: Vec3,r: number,material: Material) => {
  const mesh = part(shape('between',[r],() => new T.CylinderGeometry(r,r,1,12)),material)
  span(mesh,new T.Vector3(...from),new T.Vector3(...to))
  return mesh
}
const loaded = (length: number,plate: number,width: number) => [1,-1].flatMap(s => [
  rod(width,plate,'iron',s*(length/2-.12-width/2)), rod(width*.7,plate*.74,'frame',s*(length/2-.12+width*.35)),
  rod(.03,.028,'steel',s*(length/2-.14-width)),
])

const builders: { [K in Exclude<keyof PropKinds, 'line'>]: (spec: PropKinds[K]) => T.Object3D[] } = {
  bar: ({ length=1, r=.014, material='steel' }) => [rod(length,r,material)],
  barbell: ({ length=1.75, plate=.19 }) => [rod(length,.014), ...loaded(length,plate,.05)],
  ezbar({ length=1.05, plate=.12 }) {
    const points = [-length/2,-.26,-.17,-.06,.06,.17,.26,length/2].map((x,i): Vec3 => [x,[0,0,.025,-.025,-.025,.025,0,0][i],0])
    return [...points.slice(1).map((p,i) => between(points[i],p,.013,'steel')), ...loaded(length,plate,.04)]
  },
  plate: ({ r=.17, width=.045 }) => [rod(width,r,'iron'), rod(width+.006,r*.3,'frame')],
  dumbbell: ({ r=.055 }) => [rod(.13,.014), ...[1,-1].flatMap(s => [rod(.062,r,'iron',s*.093),rod(.012,r*.72,'frame',s*.13)])],
  // The handle passes through the origin and the bell hangs below it.
  kettlebell({ r=.1 }) {
    const handle = part(shape('handle',[],() => new T.TorusGeometry(.058,.014,12,32,Math.PI)),'iron',0,-.058,0)
    const body = part(shape('sphere',[r,32,24],() => new T.SphereGeometry(r,32,24)),'iron',0,-.088-r*.75,0)
    body.scale.y = .94
    return [handle,body,rod(.004,r*.5,'steel',0,-.088-r*.75,r*.985).rotateY(Math.PI/2)]
  },
  ball: ({ r=.14 }) => [part(shape('sphere',[r,32,24],() => new T.SphereGeometry(r,32,24)),'pad'), part(shape('ring',[r],() => new T.TorusGeometry(r,.003,8,48)),'iron')],
  wheel: () => [rod(.34,.013), rod(.045,.09,'iron'), rod(.05,.06,'pad')],
  box: ({ size, material='frame' }) => [box(...size,material)],
  pad: ({ size }) => [pad(...size)],
  roller: ({ length=.4, r=.05 }) => [rod(length,r,'pad'), rod(length+.06,.012)],
  tube: ({ path, r=.02, material='frame' }) => path.slice(1).flatMap((p,i) => [
    between(path[i],p,r,material), part(shape('sphere',[r,12,10],() => new T.SphereGeometry(r,12,10)),material,...p)]),
  // Origin on the floor beneath the hinge. The back pad runs toward -z and rises with incline; the seat runs toward +z.
  bench({ top=.42, length=.85, seat=.34, incline=0, width=.27 }) {
    const back = new T.Group()
    back.add(pad(width,.07,length,0,-.035,-length/2))
    back.position.set(0,top,0)
    back.rotation.x = T.MathUtils.degToRad(incline)
    const far = -length*.72*Math.cos(T.MathUtils.degToRad(incline))
    const high = top-.07+length*.72*Math.sin(T.MathUtils.degToRad(incline))
    return [back, pad(width,.07,seat,0,top-.035,seat/2+.005),
      box(.06,.05,seat-far,'frame',0,top-.1,(seat+far)/2-.02),
      box(.05,high-.03,.05,'frame',0,(high-.03)/2,far), box(.05,top-.09,.05,'frame',0,(top-.09)/2,seat-.08),
      box(.42,.035,.06,'frame',0,.018,far), box(.42,.035,.06,'frame',0,.018,seat-.08)]
  },
  // Two uprights in the plane z = 0, with hooks facing +z at the given height.
  rack: ({ width=1.06, height=1.7, hook=1.3 }) => [1,-1].flatMap(s => [
    box(.06,height,.06,'frame',s*width/2,height/2), box(.06,.05,.62,'frame',s*width/2,.025),
    box(.05,.03,.1,'iron',s*width/2,hook-.03,.07), box(.05,.07,.02,'iron',s*width/2,hook,.115),
  ]).concat(box(width,.06,.06,'frame',0,height-.03)),
  smith: ({ width=1.2, height=1.95 }) => [1,-1].flatMap(s => [
    rod(height,.014).rotateZ(Math.PI/2).translateX(height/2).translateY(-s*width/2),
    box(.06,height,.05,'frame',s*width/2,height/2,-.1), box(.06,.05,.6,'frame',s*width/2,.025),
  ]).concat(box(width,.06,.05,'frame',0,height-.03,-.1)),
  // A cable column whose pulley sits at the origin's x/z, at the given height. The stack is behind it, toward -z.
  tower: ({ height=2, pulley=1.9 }) => [
    ...[1,-1].flatMap(s => [box(.04,height,.05,'frame',s*.13,height/2,-.14),
      rod(height-.1,.008).rotateZ(Math.PI/2).translateX(height/2).translateY(-s*.085).translateZ(-.14)]),
    box(.3,.05,.34,'frame',0,.025,-.14), box(.3,.05,.07,'frame',0,height-.025,-.14),
    ...Array.from({length:8},(_,i) => box(.2,.042,.07,'iron',0,.09+i*.047,-.14)),
    box(.05,.05,.11,'frame',0,pulley,-.08), part(shape('pulley',[],() => new T.CylinderGeometry(.035,.035,.018,24).rotateZ(Math.PI/2)),'iron',0,pulley,0),
  ],
  pullup: ({ height=2.1, width=1.15 }) => [rod(width,.015,'steel',0,height), ...[1,-1].flatMap(s => [
    box(.06,height+.04,.06,'frame',s*width/2,height/2), box(.07,.04,.6,'frame',s*width/2,.02)])],
  // Two parallel rails along z.
  dipbars: ({ height=1.15, width=.52, length=.7 }) => [1,-1].flatMap(s => [
    rod(length,.018).rotateY(Math.PI/2).translateZ(s*width/2).translateY(height),
    ...[1,-1].map(e => box(.045,height,.045,'frame',s*width/2,height/2,e*(length/2-.06))),
    box(.06,.035,length+.1,'frame',s*width/2,.018)]),
}

function floor() {
  const geometry = new T.CircleGeometry(1,48).rotateX(-Math.PI/2)
  const colors = new Float32Array(geometry.attributes.position.count*4)
  colors[3] = .2
  geometry.setAttribute('color',new T.BufferAttribute(colors,4))
  return new T.Mesh(geometry,new T.MeshBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false }))
}

export function createGear(props: Prop[] = []) {
  const group = new T.Group()
  const items: { spec: Prop, object: T.Group }[] = [], byId: Record<string, T.Group> = {}
  for (const spec of props) {
    const object = new T.Group()
    if (spec.kind === 'line') {
      const { r=.005, material='cable' } = spec
      for (let i=1; i<spec.path.length; i++) object.add(part(shape('line',[r],() => new T.CylinderGeometry(r,r,1,10)),material))
    } else object.add(...(builders[spec.kind] as (spec: Prop) => T.Object3D[])(spec)) // TS cannot pair a kind with its builder
    group.add(object)
    items.push({ spec, object })
    if (spec.id) byId[spec.id] = object
  }
  const shadow = floor()
  group.add(shadow)
  // Reserve the last palette cell so equipment cannot select a muscle.
  group.traverse(o => {
    if ((o as T.Mesh).isMesh) for (let i=0, uv=(o as T.Mesh).geometry.attributes.uv; i<uv.count; i++) uv.setXY(i,511.5/512,.5)
  })
  const turn = new T.Quaternion(), euler = new T.Euler(), offset = new T.Vector3()
  function point(rig: Rig, target: LinePoint) {
    if ((target as Held).id) return byId[(target as Held).id].localToWorld(new T.Vector3(...(target as Held).pos))
    return locate(rig,target).at
  }
  return {
    group,
    update(rig: Rig, animated: ReturnType<typeof solve>) {
      for (const { spec, object } of items) {
        if (spec.kind === 'line') continue
        const now = spec.id && animated(spec.id)
        const { pos=[0,0,0], rot=[0,0,0] } = { ...spec, ...now }
        euler.set(...rot.map(T.MathUtils.degToRad) as Vec3,'YXZ')
        turn.setFromEuler(euler)
        if (spec.at || spec.in) {
          const anchor = locate(rig,spec.at ?? { in:spec.in!, pos })
          object.position.copy(anchor.at)
          object.quaternion.copy(anchor.q).multiply(turn)
          if (spec.at) object.position.add(offset.set(...pos).applyQuaternion(anchor.q))
        } else {
          object.position.set(...pos)
          object.quaternion.copy(turn)
        }
        object.updateMatrixWorld(true)
      }
      for (const { spec, object } of items) if (spec.kind === 'line') {
        const points = spec.path.map(target => point(rig,target))
        object.children.forEach((mesh,i) => span(mesh,points[i],points[i+1]))
      }
      const { x, z } = rig.pelvis.getWorldPosition(offset)
      shadow.position.set(x*.5,.001,z*.5)
      shadow.scale.set(.85,1,1.05)
    },
    dispose() {
      group.removeFromParent()
      group.traverse(o => {
        if (!(o as T.Mesh).geometry || o === shadow) return
        for (const [key,entry] of geometries) if (entry.value === (o as T.Mesh).geometry) {
          if (!--entry.refs) { entry.value.dispose(); geometries.delete(key) }
          break
        }
      })
      shadow.geometry.dispose()
      shadow.material.dispose()
    },
  }
}
