import path from 'node:path';
import {tmpdir} from 'node:os';
process.env.VIBECHECK_E2E_MARKER ||= path.join(tmpdir(),`vibecheck-e2e-${process.pid}.json`);
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./e2e',workers:1,timeout:60000,expect:{timeout:15000},
  use:{baseURL:'http://127.0.0.1:3177',browserName:'chromium',viewport:{width:393,height:852},timezoneId:'Europe/Istanbul',trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'node --import tsx scripts/e2e-server.ts',url:'http://127.0.0.1:3177/health',reuseExistingServer:false,timeout:30000,env:{VIBECHECK_E2E_MARKER:process.env.VIBECHECK_E2E_MARKER!}},
});
