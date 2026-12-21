## Dependencies

- After any `npm install` or dependency change, run `npm run lockfile:normalize` before committing: installs through a private registry mirror write the mirror's URLs into `package-lock.json`, and CI rejects lockfiles that resolve from any registry other than registry.npmjs.org
