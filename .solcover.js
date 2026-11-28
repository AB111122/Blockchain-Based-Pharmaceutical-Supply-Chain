module.exports = {
  configureYulOptimizer: false,
  skipFiles: ["interfaces/", "libraries/"],
  providerOptions: {
    allowUnlimitedContractSize: true,
  },
};
