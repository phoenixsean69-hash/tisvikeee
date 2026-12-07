const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const fs = require('fs');

const config = getDefaultConfig(__dirname);
const originalResolver = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (platform === 'web' && moduleName === 'tslib') {
        const entry = require.resolve('tslib', {
            paths: [path.dirname(context.originModulePath)]
        });

        const directory = path.dirname(entry);

        for (const name of ['tslib.es6.js', 'tslib.es6.mjs']) {
            const file = path.join(directory, name);

            if (fs.existsSync(file)) {
                return {
                    type: 'sourceFile',
                    filePath: file
                };
            }
        }
    }

    return originalResolver
        ? originalResolver(context, moduleName, platform)
        : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
