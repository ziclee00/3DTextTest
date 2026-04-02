// Ensure Pretendard is properly applied
const FONT_FAMILY = '"Pretendard", sans-serif';

// UI Elements
const canvas = document.getElementById('main-canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true }); // optimize for getImageData
const threeContainer = document.getElementById('three-container');

const modeToggle = document.getElementById('mode-toggle');
const shapeSelect = document.getElementById('shape-select');
const sizeSlider = document.getElementById('size-slider');
const sizeValue = document.getElementById('size-value');
const spacingSlider = document.getElementById('spacing-slider');
const spacingValue = document.getElementById('spacing-value');

const controls2d = document.getElementById('controls-2d');
const controls3d = document.getElementById('controls-3d');

const outlineDistSlider = document.getElementById('outline-dist-slider');
const outlineDistValue = document.getElementById('outline-dist-value');
const outlineThickSlider = document.getElementById('outline-thick-slider');
const outlineThickValue = document.getElementById('outline-thick-value');
const outlineWiggleSlider = document.getElementById('outline-wiggle-slider');
const outlineWiggleValue = document.getElementById('outline-wiggle-value');

const depthSlider = document.getElementById('depth-slider');
const depthValue = document.getElementById('depth-value');

const clearBtn = document.getElementById('clear-btn');
const ambientHint = document.getElementById('empty-hint');

// State
let textInput = "";
let renderMode = modeToggle.value; // '2d' or '3d'
let moduleSize = parseInt(sizeSlider.value, 10);
let moduleSpacing = parseInt(spacingSlider.value, 10);
let moduleShape = shapeSelect.value;
let canvasWidth, canvasHeight;

// 2D Outline State
let outlineDist = parseInt(outlineDistSlider.value, 10);
let outlineThick = parseInt(outlineThickSlider.value, 10);
let outlineWiggle = parseInt(outlineWiggleSlider.value, 10);

// 3D State
let zDepth = parseInt(depthSlider.value, 10);

// Offscreen canvas for rendering text and extracting pixel data
const offCanvas = document.createElement('canvas');
const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });

// Three.js Globals
let scene, camera, renderer, controls, instancedMesh;
let particlesData = []; // Array to hold {x, y} coordinates of text pixels
let outlinePaths = []; // Array to hold continuous boundary paths for 2D squiggly line

// Animation Globals
let animationId;
let time = 0;

// Initialize
function init() {
    initThreeJS();
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    // Binding UI events
    modeToggle.addEventListener('change', (e) => {
        renderMode = e.target.value;
        if(renderMode === '2d') {
            controls2d.style.display = 'block';
            controls3d.style.display = 'none';
            canvas.style.display = 'block';
            threeContainer.style.display = 'none';
            cleanupThreeJS();
        } else {
            controls2d.style.display = 'none';
            controls3d.style.display = 'block';
            canvas.style.display = 'none';
            threeContainer.style.display = 'block';
        }
        processTextAndDraw();
    });

    shapeSelect.addEventListener('change', (e) => {
        moduleShape = e.target.value;
        processTextAndDraw();
    });

    sizeSlider.addEventListener('input', (e) => {
        moduleSize = parseInt(e.target.value, 10);
        sizeValue.textContent = moduleSize;
        processTextAndDraw();
    });
    
    spacingSlider.addEventListener('input', (e) => {
        moduleSpacing = parseInt(e.target.value, 10);
        spacingValue.textContent = moduleSpacing;
        processTextAndDraw();
    });

    outlineDistSlider.addEventListener('input', (e) => {
        outlineDist = parseInt(e.target.value, 10);
        outlineDistValue.textContent = outlineDist;
        processTextAndDraw();
    });

    outlineThickSlider.addEventListener('input', (e) => {
        outlineThick = parseInt(e.target.value, 10);
        outlineThickValue.textContent = outlineThick;
    });

    outlineWiggleSlider.addEventListener('input', (e) => {
        outlineWiggle = parseInt(e.target.value, 10);
        outlineWiggleValue.textContent = outlineWiggle;
    });

    depthSlider.addEventListener('input', (e) => {
        zDepth = parseInt(e.target.value, 10);
        depthValue.textContent = zDepth;
        if(renderMode === '3d') buildThreeJSMeshes();
    });

    clearBtn.addEventListener('click', () => {
        textInput = "";
        ambientHint.classList.remove('hidden');
        processTextAndDraw();
    });

    // Global keyboard listener
    window.addEventListener('keydown', handleGlobalKeydown);
    
    // Start Animation Loop
    animate();
    
    // Initial draw (empty)
    processTextAndDraw();
}

function initThreeJS() {
    scene = new THREE.Scene();
    
    // Setup camera
    const rect = canvas.parentElement.getBoundingClientRect();
    camera = new THREE.PerspectiveCamera(75, rect.width / rect.height, 0.1, 10000);
    camera.position.z = 800;
    
    // Setup renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(rect.width, rect.height);
    threeContainer.appendChild(renderer.domElement);
    
    // Setup controls
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(200, 500, 300);
    scene.add(dirLight);
}

function cleanupThreeJS() {
    if(instancedMesh) {
        scene.remove(instancedMesh);
        instancedMesh.geometry.dispose();
        instancedMesh.material.dispose();
        instancedMesh = null;
    }
}

function resizeCanvas() {
    // Get actual dimensions of the container
    const rect = canvas.parentElement.getBoundingClientRect();
    canvasWidth = rect.width;
    canvasHeight = rect.height;
    
    // 2D Setup
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvasWidth * dpr;
    canvas.height = canvasHeight * dpr;
    ctx.scale(dpr, dpr);
    canvas.style.width = canvasWidth + 'px';
    canvas.style.height = canvasHeight + 'px';
    
    // 3D Setup
    if(camera && renderer) {
        camera.aspect = canvasWidth / canvasHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(canvasWidth, canvasHeight);
    }
    
    processTextAndDraw();
}

function handleGlobalKeydown(e) {
    // Prevent default actions for keys like space/backspace if they cause issues
    if(e.key === "Backspace") {
        textInput = textInput.slice(0, -1);
    } else if (e.key === "Enter") {
        textInput += "\n";
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        textInput += e.key;
    } else {
        return; // Ignore modifier keys alone
    }
    
    if (textInput.length > 0) {
        ambientHint.classList.add('hidden');
    } else {
        ambientHint.classList.remove('hidden');
    }
    
    processTextAndDraw();
}

// Extract Pixels from Text
function processTextAndDraw() {
    particlesData = [];
    
    if (!textInput.trim()) {
        cleanupThreeJS();
        return;
    }

    const lines = textInput.split('\n');
    const tempFontSize = 100;
    offCtx.font = `800 ${tempFontSize}px ${FONT_FAMILY}`;
    offCtx.textBaseline = 'top';
    
    let maxLineWidth = 0;
    for(const line of lines) {
        const metrics = offCtx.measureText(line);
        if (metrics.width > maxLineWidth) maxLineWidth = metrics.width;
    }
    
    const padding = Math.min(canvasWidth, canvasHeight) * 0.1; 
    const availableWidth = canvasWidth - padding * 2;
    const availableHeight = canvasHeight - padding * 2;
    
    const tempLineHeight = tempFontSize * 1.2;
    const tempTotalHeight = lines.length * tempLineHeight;

    let scaleFactorWidth = availableWidth / Math.max(maxLineWidth, 1);
    let scaleFactorHeight = availableHeight / Math.max(tempTotalHeight, 1);
    let scaleFactor = Math.min(scaleFactorWidth, scaleFactorHeight);
    
    if (scaleFactor > Math.min(canvasWidth, canvasHeight) / 100) scaleFactor = Math.min(canvasWidth, canvasHeight) / 100; 
    
    const actualFontSize = tempFontSize * Math.max(scaleFactor, 0.1);
    const sampleRate = moduleSize + moduleSpacing; 
    
    offCtx.font = `800 ${actualFontSize}px ${FONT_FAMILY}`;
    
    let realMaxWidth = 0;
    for(const line of lines) {
       const m = offCtx.measureText(line);
       if (m.width > realMaxWidth) realMaxWidth = m.width;
    }
    
    const lineHeight = actualFontSize * 1.2;
    const realTotalHeight = lines.length * lineHeight;
    
    offcanvasWidth = Math.ceil(realMaxWidth) || 10;
    offcanvasHeight = Math.ceil(realTotalHeight) || 10;
    
    offCanvas.width = offcanvasWidth;
    offCanvas.height = offcanvasHeight;
    offCtx.clearRect(0, 0, offCanvas.width, offCanvas.height);
    
    offCtx.fillStyle = '#fff';
    offCtx.font = `800 ${actualFontSize}px ${FONT_FAMILY}`;
    offCtx.textBaseline = 'top';
    
    lines.forEach((line, index) => {
        offCtx.fillText(line, 0, index * lineHeight);
    });

    const imgData = offCtx.getImageData(0, 0, offCanvas.width, offCanvas.height);
    const data = imgData.data;
    const offsetX = (canvasWidth - offCanvas.width) / 2;
    const offsetY = (canvasHeight - offCanvas.height) / 2;

    for (let y = 0; y < offCanvas.height; y += sampleRate) {
        for (let x = 0; x < offCanvas.width; x += sampleRate) {
            const index = (y * offCanvas.width + x) * 4;
            const alpha = data[index + 3];
            
            if (alpha > 50) {
                particlesData.push({
                    x: offsetX + x,
                    y: offsetY + y
                });
            }
        }
    }

    if(renderMode === '2d' && outlineDist > 0) {
        offCtx.strokeStyle = '#fff';
        offCtx.lineJoin = 'round';
        offCtx.lineWidth = outlineDist * 2;
        lines.forEach((line, index) => {
            offCtx.strokeText(line, 0, index * lineHeight);
        });
        outlinePaths = getMarchingSquaresContours(offCtx, offCanvas.width, offCanvas.height, 6);
    } else {
        outlinePaths = [];
    }

    if(renderMode === '3d') {
        buildThreeJSMeshes();
    }
}

function buildThreeJSMeshes() {
    cleanupThreeJS();
    if(particlesData.length === 0) return;

    let geometry;
    const size = moduleSize;
    
    switch(moduleShape) {
        case 'circle':
            geometry = new THREE.SphereGeometry(size/2, 16, 16);
            break;
        case 'square':
            geometry = new THREE.BoxGeometry(size, size, size);
            break;
        case 'polygon':
            geometry = new THREE.TetrahedronGeometry(size/1.5);
            break;
        default:
            geometry = new THREE.BoxGeometry(size, size, size);
    }
    
    // Create material
    const material = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.4,
        metalness: 0.1
    });

    // Calculate center offset so it rotates around the middle
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    particlesData.forEach(p => {
        if(p.x < minX) minX = p.x;
        if(p.x > maxX) maxX = p.x;
        if(p.y < minY) minY = p.y;
        if(p.y > maxY) maxY = p.y;
    });
    
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const zOffset = ((zDepth-1) * (moduleSize + moduleSpacing)) / 2;

    const count = particlesData.length * zDepth;
    instancedMesh = new THREE.InstancedMesh(geometry, material, count);
    
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let index = 0;

    for(let z = 0; z < zDepth; z++) {
        for(let i = 0; i < particlesData.length; i++) {
            const p = particlesData[i];
            
            // Map 2D coordinates to 3D. 
            // In Three.js, Y goes up, so we invert Y.
            dummy.position.x = p.x - centerX;
            dummy.position.y = -(p.y - centerY); 
            dummy.position.z = - (z * (moduleSize + moduleSpacing)) + zOffset;
            
            dummy.updateMatrix();
            instancedMesh.setMatrixAt(index, dummy.matrix);
            
            // Add slight color variation
            const lightness = mapValue(z, 0, Math.max(zDepth-1, 1), 0.5, 0.8);
            color.setHSL(0.57, 0.8, lightness); // HSL for #38bdf8 is ~205 deg (0.57)
            instancedMesh.setColorAt(index, color);
            
            index++;
        }
    }

    instancedMesh.instanceMatrix.needsUpdate = true;
    if(instancedMesh.instanceColor) instancedMesh.instanceColor.needsUpdate = true;

    scene.add(instancedMesh);
}


function getMarchingSquaresContours(ctx, width, height, step) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;

    const cols = Math.ceil(width / step) + 1;
    const rows = Math.ceil(height / step) + 1;
    const field = new Array(rows).fill(0).map(() => new Float32Array(cols));

    for(let r=0; r<rows; r++) {
        for(let c=0; c<cols; c++) {
            const px = c * step;
            const py = r * step;
            if(px >= width || py >= height) {
                field[r][c] = 0;
            } else {
                const alpha = data[(py * width + px) * 4 + 3];
                field[r][c] = alpha > 128 ? 1 : 0;
            }
        }
    }

    const segments = [];
    
    for(let r=0; r<rows-1; r++) {
        for(let c=0; c<cols-1; c++) {
            const v0 = field[r][c];
            const v1 = field[r][c+1];
            const v2 = field[r+1][c+1];
            const v3 = field[r+1][c];
            
            const state = (v0 ? 8 : 0) | (v1 ? 4 : 0) | (v2 ? 2 : 0) | (v3 ? 1 : 0);
            
            if(state === 0 || state === 15) continue;
            
            const p0x = c*step, p0y = r*step;
            const pOpts = [
                {x: p0x + step/2, y: p0y}, // top mid
                {x: p0x + step, y: p0y + step/2}, // right mid
                {x: p0x + step/2, y: p0y + step}, // bottom mid
                {x: p0x, y: p0y + step/2} // left mid
            ];
            
            const addSeg = (e1, e2) => segments.push({p1: pOpts[e1], p2: pOpts[e2]});

            switch(state) {
                case 1: addSeg(3, 2); break;
                case 2: addSeg(2, 1); break;
                case 3: addSeg(3, 1); break;
                case 4: addSeg(1, 0); break;
                case 5: addSeg(3, 0); addSeg(1, 2); break;
                case 6: addSeg(2, 0); break;
                case 7: addSeg(3, 0); break;
                case 8: addSeg(0, 3); break;
                case 9: addSeg(0, 2); break;
                case 10: addSeg(0, 1); addSeg(2, 3); break;
                case 11: addSeg(0, 1); break;
                case 12: addSeg(1, 3); break;
                case 13: addSeg(1, 2); break;
                case 14: addSeg(2, 3); break;
            }
        }
    }
    
    const ptHash = (p) => `${Math.round(p.x)},${Math.round(p.y)}`;
    const pointMap = new Map();
    
    for(const seg of segments) {
        const h1 = ptHash(seg.p1);
        const h2 = ptHash(seg.p2);
        
        if(!pointMap.has(h1)) pointMap.set(h1, []);
        if(!pointMap.has(h2)) pointMap.set(h2, []);
        
        pointMap.get(h1).push(seg);
        pointMap.get(h2).push(seg); 
    }
    
    const paths = [];
    const used = new Set();
    
    for(const seg of segments) {
        if(used.has(seg)) continue;
        
        const path = [seg.p1];
        let currentSeg = seg;
        let pCurrent = seg.p2;
        used.add(currentSeg);
        
        while(true) {
            path.push(pCurrent);
            const candidates = pointMap.get(ptHash(pCurrent));
            if(!candidates) break;
            
            let nextSeg = null;
            for(const cand of candidates) {
                if(!used.has(cand)) {
                    nextSeg = cand;
                    break;
                }
            }
            if(!nextSeg) break; 
            
            used.add(nextSeg);
            pCurrent = (ptHash(nextSeg.p1) === ptHash(pCurrent)) ? nextSeg.p2 : nextSeg.p1;
        }
        paths.push(path);
    }
    return paths;
}

// Marching approach to draw wiggly border
function drawSquigglyOutline() {
    if(outlinePaths.length === 0 || outlineDist === 0) return;

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = outlineThick;
    ctx.lineJoin = 'round';
    
    const offsetX = (canvasWidth - offCanvas.width) / 2;
    const offsetY = (canvasHeight - offCanvas.height) / 2;

    ctx.beginPath();
    
    outlinePaths.forEach(path => {
        if(path.length === 0) return;
        
        for(let i=0; i<path.length; i++) {
            const p = path[i];
            
            // Traveling wave effect
            const t = i / path.length; 
            const numWaves = Math.max(1, Math.floor(path.length / 10)); // One wave per 10 points
            const phase = t * Math.PI * 2 * numWaves;
            
            const wiggleX = Math.sin(time * 0.005 + phase) * outlineWiggle;
            const wiggleY = Math.cos(time * 0.005 + phase) * outlineWiggle;
            
            const finalX = offsetX + p.x + wiggleX;
            const finalY = offsetY + p.y + wiggleY;
            
            if(i === 0) {
                ctx.moveTo(finalX, finalY);
            } else {
                ctx.lineTo(finalX, finalY);
            }
        }
        ctx.closePath(); 
    });
    
    ctx.stroke();
    
    // Add glowing effect
    ctx.shadowBlur = outlineThick * 4;
    ctx.shadowColor = '#0ea5e9';
    ctx.stroke();
    ctx.shadowBlur = 0;
}

// Draw the particle typographic art for 2D
function draw2DArt() {
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    if(particlesData.length === 0) return;

    ctx.fillStyle = '#f0f4f8';

    particlesData.forEach(p => {
        // Add a slight lightness variation based on position
        const lightnessX = mapValue(p.x, 0, canvasWidth, 60, 100);
        const lightnessY = mapValue(p.y, 0, canvasHeight, 60, 100);
        ctx.fillStyle = `hsl(205, 80%, ${(lightnessX+lightnessY)/2}%)`;

        drawModule(ctx, p.x, p.y, moduleSize, moduleShape);
    });

    drawSquigglyOutline();
}

function animate(t) {
    time = t;
    if(renderMode === '2d') {
        draw2DArt();
    } else {
        if(controls) controls.update();
        if(renderer && scene && camera) {
            renderer.render(scene, camera);
        }
    }
    animationId = requestAnimationFrame(animate);
}

// Draw the specific shape at x,y (2D)
function drawModule(ctx, x, y, size, shape) {
    ctx.beginPath();
    const halfSize = size / 2;

    switch(shape) {
        case 'circle':
            ctx.arc(x + halfSize, y + halfSize, halfSize, 0, Math.PI * 2);
            break;
        case 'square':
            // Rounded square for a better look
            const radius = Math.min(size * 0.2, 5); 
            ctx.roundRect(x, y, size, size, radius); 
            break;
        case 'polygon':
            // Draw a triangle
            ctx.moveTo(x + halfSize, y);
            ctx.lineTo(x + size, y + size);
            ctx.lineTo(x, y + size);
            ctx.closePath();
            break;
    }
    ctx.fill();
}

// Math Utility
function mapValue(value, inMin, inMax, outMin, outMax) {
    return ((value - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin;
}

// Start
// Wait for fonts to load before first drawing
document.fonts.ready.then(() => {
    init();
});
