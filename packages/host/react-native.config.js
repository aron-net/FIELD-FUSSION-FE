module.exports = {
  commands: require('@callstack/repack/commands/rspack'),
  project: {
    android: {
      packageName: 'com.ezyfarm.mobile',
    },
    ios: {
      automaticPodsInstallation: true,
    },
  },
};
