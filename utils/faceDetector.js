/**
 * AI Face Detector Utility (Privacy & Safety Shield)
 * Detects human faces in uploaded images using TensorFlow.js & BlazeFace model.
 */
const tf = require('@tensorflow/tfjs');
const blazeface = require('@tensorflow-models/blazeface');
const jpeg = require('jpeg-js');
const { PNG } = require('pngjs');
const fs = require('fs');
const path = require('path');

let model = null;

async function getModel() {
    if (!model) {
        await tf.ready();
        model = await blazeface.load();
    }
    return model;
}

/**
 * Decodes image file buffer into 3D Tensor [height, width, 3]
 */
function imageToTensor(filePath) {
    const buffer = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();

    let width, height, data;

    if (ext === '.png') {
        const png = PNG.sync.read(buffer);
        width = png.width;
        height = png.height;
        data = png.data;
    } else {
        const raw = jpeg.decode(buffer, { useTTA: false, formatAsRGBA: true });
        width = raw.width;
        height = raw.height;
        data = raw.data;
    }

    // Convert RGBA buffer to RGB array
    const numPixels = width * height;
    const values = new Int32Array(numPixels * 3);
    for (let i = 0; i < numPixels; i++) {
        values[i * 3] = data[i * 4];       // Red
        values[i * 3 + 1] = data[i * 4 + 1]; // Green
        values[i * 3 + 2] = data[i * 4 + 2]; // Blue
    }

    return tf.tensor3d(values, [height, width, 3], 'int32');
}

/**
 * Detects if an image contains one or more human faces
 * @param {string} filePath - Path to image file
 * @returns {Promise<boolean>} True if human face detected
 */
async function detectHumanFace(filePath) {
    let tensor = null;
    try {
        const faceModel = await getModel();
        tensor = imageToTensor(filePath);

        const predictions = await faceModel.estimateFaces(tensor, false);
        return predictions && predictions.length > 0;
    } catch (err) {
        console.error('Face detection warning:', err.message);
        return false;
    } finally {
        if (tensor) {
            tensor.dispose();
        }
    }
}

module.exports = { detectHumanFace };
