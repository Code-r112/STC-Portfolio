#!/usr/bin/env node
/**
 * generate.js - Legacy Full Build Wrapper
 * This file is now simply a wrapper that calls the incremental engine with --force.
 * This guarantees that `npm run build` always gives you a clean slate, 
 * while keeping 100% of the logic perfectly DRY in incremental-build.js.
 */

const { spawn } = require('child_process');
const path = require('path');

console.log('='.repeat(70));
console.log('🚀 Initiating Full Clean Rebuild');
console.log('='.repeat(70));
console.log('Note: generate.js now delegates to incremental-build.js --force to ensure DRY code.');

const args = [path.join(__dirname, 'incremental-build.js'), '--force'];
const builder = spawn('node', args, { stdio: 'inherit' });

builder.on('close', (code) => {
    if (code === 0) {
        console.log('\n✅ Full build completed successfully.');
    } else {
        console.error(`\n❌ Full build failed with code ${code}.`);
        process.exit(code);
    }
});