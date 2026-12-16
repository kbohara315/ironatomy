import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { exercises } from '../src/exercises.js'

test('every exercise has exactly one thumbnail', () => {
  assert.deepEqual(readdirSync('public/thumbs').sort(), Object.keys(exercises).map(id => id+'.webp').sort())
})
