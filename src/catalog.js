import cells from './structures.json' with { type: 'json' }

export const muscles = {
  pecs: ['Pectoralis major', 'Chest', 'Draws the upper arms across the chest.'],
  deltoid_anterior: ['Anterior deltoid', 'Front shoulder', 'Raises the arm forward and assists pressing movements.'],
  triceps: ['Triceps brachii', 'Back of upper arm', 'Straightens the elbow during the upward press.', 'back'],
  quads: ['Quadriceps', 'Front thigh', 'Straighten the knees as you rise.'],
  gluteus_maximus: ['Gluteus maximus', 'Glutes', 'Extends the hip to bring the torso upright.', 'back'],
  adductor_magnus: ['Adductor magnus', 'Inner thigh', 'Helps extend the hip from a deep squat.', 'back'],
  hamstrings: ['Hamstrings', 'Back thigh', 'Help extend the hip and stabilize the knee.', 'back'],
  biceps: ['Biceps brachii', 'Front of upper arm', 'Bends the elbow and turns the palm upward.'],
  brachialis: ['Brachialis', 'Upper arm', 'Bends the elbow beneath the biceps.', 'side'],
  brachioradialis: ['Brachioradialis', 'Forearm', 'Helps bend the elbow, especially with a neutral grip.', 'side'],
  rectus_abdominis: ['Rectus abdominis', 'Abs', 'Flexes the trunk and helps stabilize the pelvis.'],
  external_oblique: ['External oblique', 'Side abdomen', 'Rotates and bends the trunk.'],
  latissimus_dorsi: ['Latissimus dorsi', 'Back', 'Draws the upper arm down and back.', 'back'],
  traps: ['Trapezius', 'Upper back', 'Moves and stabilizes the shoulder blades.', 'back'],
  deltoid_lateral: ['Lateral deltoid', 'Side shoulder', 'Raises the arm out to the side.', 'side'],
  calves: ['Gastrocnemius', 'Calves', 'Raises the heel and assists knee flexion.', 'back'],
  tibialis_anterior: ['Tibialis anterior', 'Shins', 'Lifts the front of the foot.'],
}

export const exercises = {
  push_up: {
    name: 'Push-up', area: 'Chest', upperBody: true, primary: ['pecs'], secondary: ['deltoid_anterior', 'triceps'],
    steps: ['Start in a high plank with hands slightly wider than shoulders.', 'Bend your elbows and lower your chest, keeping your body in a straight line.', 'Press through your palms to return to the start.'],
  },
  squat: {
    name: 'Squat', area: 'Legs', primary: ['quads', 'gluteus_maximus'], secondary: ['hamstrings', 'adductor_magnus'],
    steps: ['Stand with feet about shoulder-width apart.', 'Bend your hips and knees together, keeping your heels down.', 'Push through your feet to return to standing.'],
  },
  curl: {
    name: 'Bicep curl', area: 'Arms', upperBody: true, primary: ['biceps'], secondary: ['brachialis', 'brachioradialis'],
    steps: ['Stand tall with your palms facing forward.', 'Bend both elbows to raise your hands toward your shoulders. Keep your upper arms close to your sides.', 'Lower your hands slowly without swinging your torso.'],
  },
}

export const names = {}
export const regions = {}
for (const [cell, [base, label]] of Object.entries(cells)) {
  let id = base
  if (/^(rectus_femoris|vastus_)/.test(base)) id = 'quads'
  if (/^(biceps_femoris|semitendinosus|semimembranosus)/.test(base)) id = 'hamstrings'
  if (base.startsWith('trapezius_')) id = 'traps'
  if (base.startsWith('gastrocnemius_')) id = 'calves'
  regions[cell] = id
  names[id] = muscles[id]?.[0] ?? label
}
