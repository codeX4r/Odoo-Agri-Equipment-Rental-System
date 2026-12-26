export type Stage = 'sow' | 'harvest' | 'grow'
export type Service = 'seed_drill' | 'harvester' | 'water_pump'

type Window = { task: string; from: string; to: string }

// The API gives the current or next window for each task independently.
export function inGrowingSeason(windows: Window[], month: string) {
  const sow = windows.find(w => w.task === 'sow')
  const harvest = windows.find(w => w.task === 'harvest')
  if (!sow || !harvest) return false
  return month <= harvest.to && (sow.from <= month || harvest.from < sow.from)
}

export function serviceFor(stage: Stage, pop: number, services: Service[]) {
  if (pop >= 50) return
  const service = stage === 'grow' ? 'water_pump' : stage === 'sow' ? 'seed_drill' : 'harvester'
  return services.includes(service) ? service : undefined
}

export function cropImpact(task: Stage, pop: number): [string, string] {
  const wet = pop >= 50
  if (task === 'sow') return wet
    ? ['Standing water can slow germination. Check drainage after rain.', 'पानी भरने से अंकुरण धीमा हो सकता है। बारिश के बाद निकासी जाँचें।']
    : ['Dry soil can delay sprouting. Check moisture at seed depth.', 'सूखी मिट्टी में अंकुर देर से निकल सकते हैं। बीज की गहराई पर नमी जाँचें।']
  if (task === 'harvest') return wet
    ? ['Rain can dampen cut crops. Keep harvested produce covered.', 'बारिश में कटी फसल भीग सकती है। उसे ढककर रखें।']
    : ['Drier weather can help cut crops dry. Check moisture before storage.', 'सूखे मौसम में कटी फसल जल्दी सूख सकती है। भंडारण से पहले नमी जाँचें।']
  return wet
    ? ['Waterlogged roots can slow growth. Check for standing water after rain.', 'पानी भरने से जड़ों की बढ़त रुक सकती है। बारिश के बाद खेत जाँचें।']
    : ['Dry roots can slow growth. Check soil moisture before irrigating.', 'नमी की कमी से बढ़वार धीमी हो सकती है। सिंचाई से पहले मिट्टी जाँचें।']
}
