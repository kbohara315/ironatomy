import chest from './chest.js'
import back from './back.js'
import shoulders from './shoulders.js'
import arms from './arms.js'
import squats from './squats.js'
import steps from './steps.js'
import hinges from './hinges.js'
import core from './core.js'

// curl is procedural; push_up and squat are fetched as sampled tracks. The rest are choreographed here.
export const clips = { curl:'curl', ...chest, ...back, ...shoulders, ...arms, ...squats, ...steps, ...hinges, ...core }
