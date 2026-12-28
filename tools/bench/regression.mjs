import {preview} from 'vite'
import assert from 'node:assert/strict'

// Use one local production bundle, a fresh browser per suite and disposable
// test folders. Never overwrite the evidence saved for an earlier phase.
const suites=['player','audio','modes']
const selection=process.argv.slice(2)
const server=await preview({preview:{host:'localhost',port:4173,strictPort:true}})
try {
  process.argv.push('--preview','--draft')
  for(const name of selection.length?selection:suites) {
    assert.ok(suites.includes(name))
    console.log('Starting',name)
    await import('./'+name+'.mjs')
  }
} finally {await server.close()}
