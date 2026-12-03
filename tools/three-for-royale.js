/* ============================================================
   Build royale/lib/three.js: the parts of three.js the game uses,
   in one ordinary script (window.THREE). Saved in the repo, so the
   site never loads it from anywhere else.

       npm install --no-save three@0.185.1 esbuild@0.25.12
       node tools/three-for-royale.js

   Only needed again to add a part to the list or update three.js.
   ============================================================ */
const path = require('path');
const fs = require('fs');
const esbuild = require('esbuild');

const PARTS = ['WebGLRenderer', 'Scene', 'PerspectiveCamera', 'OrthographicCamera', 'Group', 'Object3D', 'Mesh', 'SkinnedMesh', 'InstancedMesh', 'Skeleton', 'Bone', 'Sprite', 'Points', 'LineSegments',
    'BufferGeometry', 'BufferAttribute', 'Float32BufferAttribute', 'Uint16BufferAttribute', 'InstancedBufferAttribute', 'PlaneGeometry', 'CircleGeometry', 'RingGeometry', 'BoxGeometry', 'SphereGeometry', 'CylinderGeometry', 'ConeGeometry', 'TorusGeometry', 'ShapeGeometry', 'ExtrudeGeometry', 'Shape', 'Path',
    'MeshStandardMaterial', 'MeshLambertMaterial', 'MeshBasicMaterial', 'ShaderMaterial', 'SpriteMaterial', 'PointsMaterial', 'LineBasicMaterial', 'Texture', 'CanvasTexture', 'DataTexture', 'WebGLRenderTarget', 'PMREMGenerator',
    'HemisphereLight', 'DirectionalLight', 'AmbientLight', 'Fog', 'Color', 'Vector2', 'Vector3', 'Vector4', 'Quaternion', 'Euler', 'Matrix3', 'Matrix4', 'Box3', 'Sphere', 'Plane', 'Ray', 'Raycaster', 'MathUtils',
    'AnimationMixer', 'AnimationClip', 'LoopOnce', 'LoopRepeat', 'FrontSide', 'BackSide', 'DoubleSide', 'AdditiveBlending', 'NormalBlending', 'NearestFilter', 'LinearFilter', 'LinearMipmapLinearFilter', 'RepeatWrapping', 'ClampToEdgeWrapping',
    'SRGBColorSpace', 'PCFShadowMap', 'BasicShadowMap', 'NeutralToneMapping', 'NoToneMapping'];

esbuild.buildSync({
    stdin: {
        contents: 'export { ' + PARTS.join(', ') + " } from 'three';\n" +
            "export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';\n" +
            "export { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';\n" +
            "export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';\n" +
            "export { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';\n",
        resolveDir: path.join(__dirname, '..')
    },
    nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
    bundle: true, minify: true, format: 'iife', globalName: 'THREE', target: 'es2020', legalComments: 'none',
    banner: { js: '/* three.js, MIT licence, (c) 2010-2026 three.js authors. See ../CREDITS.txt. Built by tools/three-for-royale.js */' },
    outfile: path.join(__dirname, '..', 'royale', 'lib', 'three.js')
});
console.log('royale/lib/three.js: ' + fs.statSync(path.join(__dirname, '..', 'royale', 'lib', 'three.js')).size + ' bytes');
