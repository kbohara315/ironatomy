import type { Clips } from '../types.ts'
import chest from './chest.ts'
import back from './back.ts'
import shoulders from './shoulders.ts'
import arms from './arms.ts'
import squats from './squats.ts'
import steps from './steps.ts'
import hinges from './hinges.ts'
import core from './core.ts'

export const clips: Clips = { ...chest, ...back, ...shoulders, ...arms, ...squats, ...steps, ...hinges, ...core }
