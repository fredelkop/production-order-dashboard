import { closeDb } from '../src/config/db.js';
import { runCleanup } from '../src/services/maintenanceService.js';

const counts = runCleanup();
console.log('Retention cleanup finished:', counts);
closeDb();
