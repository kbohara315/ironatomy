import { groups } from './exercises.js'

export function recommend(profile = {}, exercises = {}) {
  const days = Number.isInteger(profile.days) && profile.days >= 1 && profile.days <= 7 ? profile.days : 3
  const split = days <= 3 ? Array(days).fill('Full body') : days === 4 ? ['Upper','Lower','Upper','Lower'] : days === 5 ? ['Upper','Lower','Push','Pull','Legs'] : ['Push','Pull','Legs','Push','Pull','Legs',...(days === 7 ? ['Rest'] : [])]
  const matching = Object.keys(exercises).filter(id => !profile.gear || exercises[id]?.equipment?.includes(profile.gear))
  const count = Math.min(10,Math.max(1,Math.floor((Number.isFinite(profile.minutes) ? profile.minutes : 30)/8)),matching.length)
  const goal = { muscle:['8–12',90], fatloss:['10–15',75], strength:['4–6',150], endurance:['15–20',60], active:['8–12',75] }[profile.goal] || ['8–12',75]
  const groupNames = Object.keys(groups), available = groupNames.filter(group => groups[group] && Object.values(groups[group]).flat().some(id => matching.includes(id)))
  const defaultArea = profile.focus?.find(area => available.includes(area)) || (available.includes('Full body') ? 'Full body' : available[0] || null)
  return { count, sets:{ beginner:2,intermediate:3,advanced:4 }[profile.level] || 2, reps:goal[0], restSeconds:goal[1], split, defaultArea }
}
