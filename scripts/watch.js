#!/usr/bin/env node
/**
 * watch.js - Monitors Excel files and templates for changes and triggers build
 * Upgraded to use incremental-build.js for lightning-fast dev rebuilds.
 */

const chokidar = require('chokidar');
const { spawn } = require('child_process');
const path = require('path');

const EXCEL_FILE = path.join(__dirname, '../products-template.xlsx');
const TEMPLATES_DIR = path.join(__dirname, '../templates');
const COMPONENTS_DIR = path.join(__dirname, '../components');

let isBuilding = false;

function triggerBuild(forceFullRebuild = false) {
    if (isBuilding) {
        console.log('⏳ Build already in progress. Waiting...');
        return;
    }

    isBuilding = true;
    console.log(`\n🚀 Triggering ${forceFullRebuild ? 'FULL' : 'INCREMENTAL'} build...`);

    // We now use incremental-build.js for everything!
    // If it's a template change, we pass --force to ignore hashes and rebuild all HTML.
    const args = [path.join(__dirname, 'incremental-build.js')];
    if (forceFullRebuild) args.push('--force');

    const builder = spawn('node', args, { stdio: 'inherit' });

    builder.on('close', (code) => {
        isBuilding = false;
        if (code === 0) {
            console.log('\n✅ Build completed successfully. Watching for changes...');
        } else {
            console.error(`\n❌ Build failed with code ${code}. Watching for changes...`);
        }
    });
}

// Initial Build (always incremental on start)
triggerBuild(false);

// Watch Excel File (Incremental Build)
console.log(`\n👀 Watching Excel file: ${EXCEL_FILE}`);
chokidar.watch(EXCEL_FILE, { persistent: true, awaitWriteFinish: true }).on('change', () => {
    console.log('\n📝 Excel file changed! Triggering fast incremental rebuild.');
    triggerBuild(false);
});

// Watch Templates & Components (Full Rebuild required)
console.log(`👀 Watching HTML templates: ${TEMPLATES_DIR}`);
console.log(`👀 Watching Components: ${COMPONENTS_DIR}\n`);
chokidar.watch([TEMPLATES_DIR, COMPONENTS_DIR], { persistent: true }).on('change', (changedPath) => {
    console.log(`\n🎨 Template/Component changed: ${path.basename(changedPath)}`);
    console.log('Triggering full forced rebuild to apply template changes across all pages.');
    triggerBuild(true);
});