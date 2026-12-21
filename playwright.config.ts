import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  retries: 0,
  reporter: 'list',
  use: { browserName: 'chromium' },
  projects: [
    { name: 'dev', use: { baseURL: 'http://127.0.0.1:4174' } },
    { name: 'preview', use: { baseURL: 'http://127.0.0.1:4173' } },
    { name: 'webkit-mobile', testMatch: ['**/fourth-revision.spec.ts','**/ui-polish.spec.ts','**/processing.spec.ts','**/batch-delivery.spec.ts','**/satisfaction.spec.ts','**/dev-08-6.spec.ts','**/negotiation-stock.spec.ts','**/register-transition.spec.ts','**/customer-layout.spec.ts','**/apocalypse-terminal.spec.ts','**/survivor-log.spec.ts','**/deployment-scene.spec.ts','**/fixed-audio.spec.ts','**/night-combat.spec.ts','**/viewport-layout.spec.ts','**/dev-toolbox.spec.ts','**/dev14.spec.ts','**/dev15.spec.ts','**/dev17.spec.ts','**/dev18.spec.ts','**/dev19.spec.ts','**/dev20.spec.ts'], grep: /long three-column terminal|radio group centered|bag popup keeps|receipt voucher safety|pair order keeps workbench|batch counter drag|tip jar sits|package agreement survives|reminder ticker|physical shelf slots|stock-backed negotiation UI|register transition|customer layout|water flow remains visible|apocalypse terminal|survivor log|deployment scene|fixed audio|night combat|viewport layout|dev toolbox mobile|dev14|dev15 UI|DEV-17 live night|DEV-17 deployment|DEV-18 UI|DEV-19 UI|DEV-20 UI/, use: { ...devices['iPhone 13'], browserName:'webkit', baseURL: 'http://127.0.0.1:4173' } },
  ],
  webServer: [
    { command: 'npm run dev -- --port 4174 --strictPort', url: 'http://127.0.0.1:4174', reuseExistingServer: false },
    { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://127.0.0.1:4173', reuseExistingServer: false },
  ],
});
