// Runs before every test file: tests must never open the real database.
import { DATABASE_PATH } from '$app/env/private';

if (DATABASE_PATH !== ':memory:') {
	throw new Error(`Tests need DATABASE_PATH=:memory: (from .env.test), not ${DATABASE_PATH}`);
}
