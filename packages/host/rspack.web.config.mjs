import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import rspack from '@rspack/core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

class EmitPwaServiceWorkerPlugin {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap(
      'EmitPwaServiceWorkerPlugin',
      compilation => {
        compilation.hooks.processAssets.tap(
          {
            name: 'EmitPwaServiceWorkerPlugin',
            stage: rspack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
          },
          () => {
            const precacheAssets = Object.keys(compilation.assets)
              .filter(
                filename =>
                  filename === 'index.html' ||
                  filename === 'manifest.webmanifest' ||
                  filename === 'offline.html' ||
                  filename.startsWith('icons/') ||
                  /^assets\/.+\.(?:js|css|png|jpe?g|svg|webp|woff2?|ttf)$/i.test(
                    filename,
                  ),
              )
              .sort();
            const template = fs.readFileSync(
              path.resolve(__dirname, 'web/service-worker.js'),
              'utf8',
            );
            const serviceWorker = [
              `self.FIELD_FUSSION_PWA_CONFIG = ${JSON.stringify({
                cacheVersion: compilation.fullHash || compilation.hash,
                precacheAssets,
              })};`,
              template,
            ].join('\n');

            compilation.emitAsset(
              'service-worker.js',
              new rspack.sources.RawSource(serviceWorker),
            );
          },
        );
      },
    );
  }
}

export default (_env, argv) => {
  const mode = argv?.mode === 'development' ? 'development' : 'production';
  const adapter = name => path.resolve(__dirname, 'web/adapters', name);

  return {
    mode,
    context: __dirname,
    target: 'web',
    entry: './web/index.js',
    output: {
      path: path.resolve(__dirname, 'dist/web'),
      publicPath: '/',
      filename: 'assets/[name].[contenthash:8].js',
      assetModuleFilename: 'assets/[name].[contenthash:8][ext]',
      clean: true,
    },
    resolve: {
      fullySpecified: false,
      extensions: [
        '.web.tsx',
        '.web.ts',
        '.web.jsx',
        '.web.js',
        '.tsx',
        '.ts',
        '.jsx',
        '.js',
        '.json',
      ],
      extensionAlias: {
        '.js': ['.web.js', '.js'],
        '.jsx': ['.web.jsx', '.jsx'],
        '.ts': ['.web.ts', '.ts'],
        '.tsx': ['.web.tsx', '.tsx'],
      },
      modules: [
        path.resolve(__dirname, 'node_modules'),
        path.resolve(__dirname, '../../node_modules'),
        'node_modules',
      ],
      alias: {
        'react-native$': path.resolve(__dirname, 'web/adapters/reactNative.js'),
        'react-native-bootsplash$': adapter('bootsplash.js'),
        'react-native-keychain$': adapter('keychain.js'),
        'react-native-webview$': adapter('webview.jsx'),
        'react-native-image-picker$': adapter('imagePicker.js'),
        '@react-native-community/geolocation$': adapter('geolocation.js'),
        '@bottom-tabs/react-navigation$': adapter('bottomTabs.js'),
        'react-native-bottom-tabs$': adapter('bottomTabs.js'),
        'super-app-showcase-sdk$': path.resolve(__dirname, '../sdk/src/web.ts'),
        'expo-font': false,
      },
    },
    module: {
      rules: [
        {
          test: /\.m?js$/,
          resolve: {
            fullySpecified: false,
          },
        },
        {
          test: /\.[jt]sx?$/,
          include: [
            path.resolve(__dirname, 'src'),
            path.resolve(__dirname, '../auth/src'),
            path.resolve(__dirname, '../sdk/src'),
            path.resolve(__dirname, 'web'),
          ],
          use: {
            loader: 'builtin:swc-loader',
            options: {
              jsc: {
                parser: {
                  syntax: 'typescript',
                  tsx: true,
                  decorators: true,
                },
                transform: {
                  react: {
                    runtime: 'automatic',
                  },
                },
                target: 'es2022',
              },
            },
          },
        },
        {
          test: /\.(png|jpe?g|gif|webp|ttf|woff2?)$/i,
          type: 'asset/resource',
        },
      ],
    },
    plugins: [
      new rspack.DefinePlugin({
        __DEV__: JSON.stringify(mode !== 'production'),
        'process.env.NODE_ENV': JSON.stringify(mode),
        'process.env.FARM_API_BASE_URL': JSON.stringify(
          process.env.FARM_API_BASE_URL ?? '',
        ),
      }),
      new rspack.HtmlRspackPlugin({
        template: path.resolve(__dirname, 'web/index.html'),
      }),
      new rspack.CopyRspackPlugin({
        patterns: [
          {
            from: 'web/manifest.webmanifest',
            to: 'manifest.webmanifest',
          },
          {
            from: 'web/offline.html',
            to: 'offline.html',
          },
          {
            from: 'web/icons',
            to: 'icons',
          },
        ],
      }),
      new EmitPwaServiceWorkerPlugin(),
    ],
  };
};
