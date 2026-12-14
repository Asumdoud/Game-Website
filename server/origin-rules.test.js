import { test } from 'node:test'
import assert from 'node:assert/strict'
import { originAllowed, parseAllowedOrigins } from '../shared/origin-rules.mjs'

test('approved Pages origins include exact production and branch preview subdomains', () => {
  const origins = parseAllowedOrigins(
    'https://game-website-ez4.pages.dev,http://localhost:5173',
  )
  assert.equal(originAllowed('https://game-website-ez4.pages.dev', origins), true)
  assert.equal(originAllowed('https://codex-mobile-cards.game-website-ez4.pages.dev', origins), true)
  assert.equal(originAllowed('https://6dd7b7be.game-website-ez4.pages.dev', origins), true)
  assert.equal(originAllowed('http://localhost:5173', origins), true)
  assert.equal(originAllowed('https://attacker.example', origins), false)
})

test('a configured branch preview shares the same approved Pages project', () => {
  const origins = parseAllowedOrigins('https://feature.game-website-ez4.pages.dev/')
  assert.equal(originAllowed('https://game-website-ez4.pages.dev', origins), true)
  assert.equal(originAllowed('https://copilot-mobile.game-website-ez4.pages.dev', origins), true)
  assert.equal(originAllowed('https://feature.game-website-ez4.pages.dev', origins), true)
  assert.equal(originAllowed('https://other-project.pages.dev', origins), false)
})

test('explicit wildcard origins remain opt-in', () => {
  assert.equal(
    originAllowed(
      'https://feature.preview.example',
      ['https://*.preview.example'],
    ),
    true,
  )
  assert.equal(
    originAllowed(
      'http://feature.preview.example',
      ['https://*.preview.example'],
    ),
    false,
  )
})
