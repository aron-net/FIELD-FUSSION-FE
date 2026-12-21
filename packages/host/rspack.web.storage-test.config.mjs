import path from 'node:path';
import {fileURLToPath} from 'node:url';

import createWebConfig from './rspack.web.config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default (env, argv) => {
  const config = createWebConfig(env, argv);

  return {
    ...config,
    entry: './web/tests/offlineStorageBrowserTest.js',
    output: {
      ...config.output,
      path: path.resolve(__dirname, 'dist/web-storage-tests'),
      clean: false,
    },
  };
};
