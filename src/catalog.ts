import cells from './structures.json' with { type: 'json' }
import type { CameraView } from './types.ts'

// The second line also keeps the body region, because search reads the first two items.
export const muscles: Record<string, [name: string, latin: string, description: string, view?: CameraView]> = {
  pecs: ['Chest', 'Pectoralis major', 'Pushes your arms forward and pulls them together in front of you.'],
  deltoid_anterior: ['Front delts', 'Anterior deltoid, front shoulder', 'Lifts your arm in front of you and helps you press.'],
  triceps: ['Triceps', 'Triceps brachii, back of upper arm', 'Straightens your elbow.', 'back'],
  quads: ['Quads', 'Quadriceps, front thigh', 'Straightens your knee when you stand up, climb or jump.'],
  gluteus_maximus: ['Glutes', 'Gluteus maximus', 'Drives your hips forward when you stand up, climb or run.', 'back'],
  adductor_magnus: ['Inner thighs', 'Adductor magnus', 'Pulls your leg inward and helps you rise from a squat.', 'back'],
  hamstrings: ['Hamstrings', 'Back of thigh', 'Bends your knee and helps drive your hips forward.', 'back'],
  biceps: ['Biceps', 'Biceps brachii, front of upper arm', 'Bends your elbow and turns your palm up.'],
  brachialis: ['Brachialis', 'Brachialis, upper arm', 'Sits under the biceps and bends your elbow.', 'side'],
  brachioradialis: ['Forearms', 'Brachioradialis', 'Helps bend your elbow, most of all with your thumb pointing up.', 'side'],
  rectus_abdominis: ['Abs', 'Rectus abdominis', 'Curls your upper body forward and keeps your lower back from arching.'],
  external_oblique: ['Obliques', 'External oblique, side abdomen', 'Turns your upper body and bends it to the side.'],
  latissimus_dorsi: ['Lats', 'Latissimus dorsi, back', 'Pulls your arm down and back, as in a pull-up or row.', 'back'],
  traps: ['Traps', 'Trapezius, upper back', 'Lifts your shoulder blades and pulls them together.', 'back'],
  deltoid_lateral: ['Side delts', 'Lateral deltoid, side shoulder', 'Lifts your arm out to the side.', 'side'],
  calves: ['Calves', 'Gastrocnemius', 'Lifts your heel when you walk, run or jump.', 'back'],
  deltoid_posterior: ['Rear delts', 'Posterior deltoid, rear shoulder', 'Pulls your arm backward and out to the side.', 'back'],
  erector_spinae: ['Lower back', 'Erector spinae', 'Keeps your back straight and lifts you up from a bend.', 'back'],
  gluteus_medius: ['Outer glutes', 'Gluteus medius, outer hip', 'Lifts your leg to the side and keeps your hips level on one leg.', 'back'],
  soleus: ['Soleus', 'Soleus, deep calf', 'Sits under the main calf muscle and lifts your heel when your knee is bent.', 'back'],
  tibialis_anterior: ['Shins', 'Tibialis anterior', 'Lifts the front of your foot.'],
}

export const names: Record<string, string> = {}
export const regions: Record<string, string> = {}
for (const [cell, [base, label]] of Object.entries(cells)) {
  let id = base
  if (/^(rectus_femoris|vastus_)/.test(base)) id = 'quads'
  if (/^(biceps_femoris|semitendinosus|semimembranosus)/.test(base)) id = 'hamstrings'
  if (base.startsWith('trapezius_')) id = 'traps'
  if (base.startsWith('gastrocnemius_')) id = 'calves'
  regions[cell] = id
  names[id] = muscles[id]?.[0] ?? label
}

