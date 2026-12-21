const Geolocation = {
  getCurrentPosition(success, failure, options) {
    if (!navigator.geolocation) {
      failure({code: 2, message: 'Geolocation is not available.'});
      return;
    }

    navigator.geolocation.getCurrentPosition(
      position => success(position),
      error =>
        failure({
          code: error.code,
          message: error.message,
        }),
      options,
    );
  },
  requestAuthorization(success) {
    success?.();
  },
};

export default Geolocation;
