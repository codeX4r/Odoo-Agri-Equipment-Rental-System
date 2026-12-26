import assert from 'node:assert/strict'
import test from 'node:test'
import { cropImpact, inGrowingSeason, serviceFor } from '../src/portal/farmer/weather.ts'

test('weather follows the crop through sowing, winter and harvest, then stops', () => {
  const sow = { task: 'sow', from: '2027-10', to: '2027-12' }
  const harvest = { task: 'harvest', from: '2027-04', to: '2027-06' }
  assert.equal(inGrowingSeason([harvest, sow], '2027-02'), true)
  assert.equal(inGrowingSeason([harvest, sow], '2027-06'), true)
  const next = { task: 'harvest', from: '2028-04', to: '2028-06' }
  assert.equal(inGrowingSeason([sow, next], '2027-07'), false)
  assert.equal(inGrowingSeason([sow, next], '2027-10'), true)
  assert.equal(inGrowingSeason([], '2027-10'), false)
})

test('crop impacts distinguish likely rain and the seasonal task in both languages', () => {
  assert.match(cropImpact('sow', 49)[0], /seed depth/)
  assert.match(cropImpact('sow', 50)[1], /निकासी/)
  assert.match(cropImpact('grow', 60)[0], /roots/)
  assert.match(cropImpact('harvest', 80)[1], /कटी फसल/)
})

test('only suggest matching stocked services below the wet-weather threshold', () => {
  assert.equal(serviceFor('sow', 0, ['seed_drill']), 'seed_drill')
  assert.equal(serviceFor('harvest', 49, ['harvester']), 'harvester')
  assert.equal(serviceFor('grow', 20, ['water_pump']), 'water_pump')
  assert.equal(serviceFor('grow', 50, ['water_pump']), undefined)
  assert.equal(serviceFor('sow', 80, ['seed_drill']), undefined)
  assert.equal(serviceFor('harvest', 0, ['seed_drill']), undefined)
})
