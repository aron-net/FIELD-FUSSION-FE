module.exports = {
  useSharedValue: initial => ({value: initial}),
  useAnimatedStyle: factory => factory(),
  interpolateColor: (_value, _input, output) => output[0],
  withTiming: toValue => toValue,
  withSequence: (...steps) => steps[steps.length - 1],
};
