const MODEL_VERSION = 'nsfwjs@4.4.0';

function createClassifier(modelName) {
  let modelPromise;
  async function load() {
    const tf = require('@tensorflow/tfjs');
    await tf.setBackend('cpu');
    await tf.ready();
    const definition = modelName === 'MobileNetV2'
      ? require('nsfwjs/models/mobilenet_v2').MobileNetV2Model
      : require('nsfwjs/models/mobilenet_v2_mid').MobileNetV2MidModel;
    return require('nsfwjs/core').load(modelName, { modelDefinitions: [definition] });
  }
  return async rgb => {
    if (!modelPromise) modelPromise = load().catch(error => { modelPromise = null; throw error; });
    const model = await modelPromise;
    const tf = require('@tensorflow/tfjs');
    const tensor = tf.tensor3d(new Int32Array(rgb), [224, 224, 3], 'int32');
    try {
      const predictions = await model.classify(tensor, 5);
      return { modelName, modelVersion: MODEL_VERSION,
        scores: Object.fromEntries(predictions.map(p => [p.className, p.probability])) };
    } finally { tensor.dispose(); }
  };
}

module.exports = { createClassifier };
