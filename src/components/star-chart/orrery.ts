import { rift, traffic, transit } from './effects';
import * as THREE from 'three';
import { createBody, randomSequence, releaseScene } from './bodies';
import { bodies, destinations, type BodyId } from './origin';
import { atlasTextures } from './surface';

const tau = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

function makeGuides() {
	const guides = new THREE.Group();
	const strands: number[] = [],
		dots: number[] = [];
	for (const radius of [0.155, 0.3, 0.455, 0.58, 0.69, 0.82, 0.95, 1.1]) {
		for (let i = 0; i < 480; i++) {
			const theta = (tau * i) / 480;
			const y = radius * 0.94;
			strands.push(
				radius * Math.cos(theta),
				y * Math.sin(theta),
				0,
				radius * Math.cos(theta + tau / 480),
				y * Math.sin(theta + tau / 480),
				0
			);
			if (i % 2 === 0) dots.push((radius + 0.009) * Math.cos(theta), (y + 0.009) * Math.sin(theta), 0);
		}
	}
	for (let i = 0; i < 24; i++) {
		const angle = (tau * i) / 24;
		strands.push(
			0.07 * Math.cos(angle),
			0.07 * Math.sin(angle),
			0,
			1.55 * Math.cos(angle),
			1.55 * Math.sin(angle),
			0
		);
	}
	const geo = (data: number[]) => {
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
		return g;
	};
	const lines = new THREE.LineSegments(
		geo(strands),
		new THREE.LineBasicMaterial({ color: 0xe3cf9f, transparent: true, opacity: 0.18, depthWrite: false })
	);
	const orbitDots = new THREE.Points(
		geo(dots),
		new THREE.PointsMaterial({
			color: 0xf8dd9d,
			size: 1.25,
			sizeAttenuation: false,
			transparent: true,
			opacity: 0.37,
			depthWrite: false,
		})
	);
	guides.add(lines, orbitDots);
	guides.position.z = -400;
	return guides;
}

const solarRails: readonly [BodyId, BodyId][] = [
	['Earth', 'Venus'],
	['Venus', 'Mercury'],
	['Earth', 'Mars'],
	['Mars', 'Phobos'],
	['Phobos', 'Ceres'],
	['Ceres', 'Jupiter'],
	['Jupiter', 'Europa'],
	['Europa', 'Saturn'],
	['Saturn', 'Uranus'],
	['Uranus', 'Neptune'],
	['Neptune', 'Pluto'],
	['Pluto', 'Sedna'],
	['Pluto', 'Eris'],
	['Earth', 'Lua'],
	['Mars', 'Deimos'],
	['Phobos', 'Void'],
	['Europa', 'Void'],
	['Neptune', 'Void'],
	['Sedna', 'Void'],
	['Earth', 'Zariman'],
	['Void', 'Duviri'],
	['Sedna', 'Kuva Fortress'],
];

function makeJunctions() {
	const positions = new Float32Array(solarRails.length * 6);
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	const material = new THREE.LineDashedMaterial({
		color: 0xaedbff,
		dashSize: 9,
		gapSize: 7,
		transparent: true,
		opacity: 0.28,
		depthWrite: false,
	});
	const links = new THREE.LineSegments(geometry, material);
	links.position.z = -260;
	links.frustumCulled = false;
	const byId = new Map(destinations.map((d) => [d.id, d]));
	let lastNarrow: boolean | null = null;
	let lastCos = Number.NaN,
		lastSin = Number.NaN;
	let lastGx = 0,
		lastGy = 0;
	function sync(
		narrow: boolean,
		cos: number,
		sin: number,
		gx: number,
		gy: number,
		offsetX: number,
		offsetY: number,
		opacity: number
	) {
		links.position.set(offsetX, offsetY, -260);
		material.opacity = opacity;
		links.visible = opacity > 0.01;
		if (!links.visible) return;
		if (
			lastNarrow === narrow &&
			Math.abs(lastCos - cos) < 1e-5 &&
			Math.abs(lastSin - sin) < 1e-5 &&
			Math.abs(lastGx - gx) < 0.2 &&
			Math.abs(lastGy - gy) < 0.2
		) {
			return;
		}
		lastNarrow = narrow;
		lastCos = cos;
		lastSin = sin;
		lastGx = gx;
		lastGy = gy;
		let ptr = 0;
		for (const [fromId, toId] of solarRails) {
			const a = byId.get(fromId),
				b = byId.get(toId);
			if (!a || !b) continue;
			for (const d of [a, b]) {
				const [px, py] = narrow ? d.tall : d.wide;
				const x = px * 0.02 - 1,
					y = 1 - py * 0.02;
				positions[ptr++] = gx * (x * cos - y * sin);
				positions[ptr++] = gy * (y * cos + x * sin);
				positions[ptr++] = 0;
			}
		}
		geometry.attributes.position.needsUpdate = true;
		links.computeLineDistances();
	}
	return { links, sync };
}

function makeStars() {
	const rng = randomSequence(1703);
	const group = new THREE.Group();
	for (const [count, size, alpha] of [
		[2400, 1, 0.44],
		[490, 1.45, 0.68],
		[50, 2.2, 0.92],
	]) {
		const points = new THREE.BufferGeometry();
		const coords = [],
			colors = [];
		for (let i = 0; i < count; i++) {
			coords.push(rng() * 2 - 1, rng() * 2 - 1, 0);
			const lum = 0.25 + 0.75 * rng();
			colors.push(lum * (0.54 + rng() * 0.45), lum * (0.68 + 0.27 * rng()), lum);
		}
		points.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
		points.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
		group.add(
			new THREE.Points(
				points,
				new THREE.PointsMaterial({
					vertexColors: true,
					size,
					transparent: true,
					opacity: alpha,
					sizeAttenuation: false,
					depthWrite: false,
				})
			)
		);
	}
	group.position.z = -600;
	return group;
}

function makeBelt() {
	const rng = randomSequence(234);
	const geometry = new THREE.DodecahedronGeometry(1);
	const belt = new THREE.InstancedMesh(
		geometry,
		new THREE.MeshStandardMaterial({ roughness: 0.78, flatShading: true }),
		560
	);
	const rock = new THREE.Object3D();
	for (let i = 0; i < belt.count; i++) {
		const theta = tau * rng();
		const radius = 0.7 + (rng() - 0.5) * (rng() - 0.5) * 0.43;
		const size = 0.00055 + rng() ** 4 * 0.0052;
		rock.position.set(Math.cos(theta) * radius, Math.sin(theta) * radius * 0.94, rng() * 0.026);
		rock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
		rock.scale.set(size, size * (1 + rng()), size * 0.84);
		rock.updateMatrix();
		belt.setMatrixAt(i, rock.matrix);
		belt.setColorAt(i, new THREE.Color(0x9a8576).multiplyScalar(0.18 + rng() * 0.71));
	}
	belt.position.z = -300;
	return belt;
}

import { createFlightPath } from './FlightPath';
export type AtlasView = {
	path?: BodyId[];
	focus: BodyId | null;
	signals?: Set<BodyId>;
	highlights?: Set<BodyId>;
	deimos: string;
	duviri: string;
};

export function mountOrrery(
	host: HTMLElement,
	frame: HTMLElement,
	pins: Map<BodyId, HTMLButtonElement>,
	state: { current: AtlasView },
	failed: () => void
) {
	const renderer = new THREE.WebGLRenderer({
		alpha: true,
		antialias: true,
		powerPreference: 'high-performance',
	});
	const canvas = renderer.domElement;
	const scene = new THREE.Scene();
	const flightPath = createFlightPath();
	scene.add(flightPath.group);
	const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 6000);
	camera.position.z = 2800;
	const key = new THREE.DirectionalLight(0xffebcf, 3.1);
	key.position.set(-4, 5, 4);
	const back = new THREE.DirectionalLight(0x75d6ff, 3.5);
	back.position.set(4, 2, -3);
	const streaks = transit(),
		flows = traffic(solarRails.length);
	scene.add(streaks, flows.sparks);
	let jump = 1;
	const guides = makeGuides(),
		junctions = makeJunctions(),
		stars = makeStars(),
		belt = makeBelt();
	scene.add(
		guides,
		junctions.links,
		stars,
		belt,
		key,
		back,
		new THREE.HemisphereLight(0xdbeaff, 0x614835, 1.1)
	);
	let dirty = true,
		disposed = false;
	function refresh() {
		dirty = true;
	}
	const textures = atlasTextures(refresh);
	const worlds = destinations.map((body) => ({
		body,
		model: createBody(body, textures, refresh),
		flare: rift(),
		pin: pins.get(body.id)!,
		x: 0,
		y: 0,
		radius: 0,
		progress: 0,
	}));
	for (const w of worlds) w.model.root.add(w.flare);
	const sol = createBody(null, textures, refresh);
	scene.add(sol.root, ...worlds.map((w) => w.model.root));
	host.prepend(canvas);
	const motion = matchMedia('(prefers-reduced-motion: reduce)');
	const reduced = () => motion.matches || document.documentElement.dataset.wfMotion === 'off';
	let width = 0,
		height = 0,
		detailWidth = 0,
		detailHeight = 0;
	let spin = 0,
		tilt = 0,
		yaw = 0,
		slope = 1,
		zoom = 1,
		scale = 1,
		panX = 0,
		panY = 0;
	let focus: BodyId | null = null,
		expanded = 0;
	let initial = true,
		settled = false,
		onScreen = true;
	let time = 0,
		last = 0,
		raf = 0;

	function resize() {
		width = Math.max(1, host.clientWidth);
		height = Math.max(1, host.clientHeight);
		detailWidth = frame.clientWidth;
		detailHeight = frame.clientHeight;
		renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.85, Math.sqrt(3200000 / (width * height))));
		renderer.setSize(width, height, false);
		camera.left = -width / 2;
		camera.right = width / 2;
		camera.top = height / 2;
		camera.bottom = -height / 2;
		camera.updateProjectionMatrix();
		stars.scale.set(width * 0.58, height * 0.58, 1);
		settled = false;
		refresh();
	}

	function arrange(speed: number) {
		const narrow = width < 680 || height > width * 1.08;
		const unit = Math.min(width * (narrow ? 0.045 : 0.031), height * (narrow ? 0.04 : 0.066));
		const expTarget = focus ? 1 : 0;
		expanded = lerp(expanded, expTarget, speed);
		scale = lerp(scale, zoom, speed);
		let diff = Math.max(Math.abs(expanded - expTarget), Math.abs(scale - zoom));
		const field = scale * (1 + 0.86 * expanded);
		const offsetX = panX * width,
			offsetY = panY * height;
		const cos = Math.cos(yaw),
			sin = Math.sin(yaw);
		const gx = field * width * 0.5,
			gy = field * height * 0.5 * slope;
		const disk = Math.max(0.001, 1 - expanded);
		guides.position.set(offsetX, offsetY, -400);
		guides.scale.set(gx, gy, 1);
		guides.visible = expanded < 0.98;
		guides.children.forEach((child, i) => {
			(child as THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>).material.opacity =
				(i ? 0.25 : 0.125) * disk;
		});
		junctions.sync(narrow, cos, sin, gx, gy, offsetX, offsetY, 0.28 * disk);
		belt.scale.set(gx, gy, Math.min(gx, gy));
		belt.position.set(offsetX, offsetY, -300);
		belt.visible = expanded < 0.65;
		sol.root.scale.setScalar(unit * 1.01 * disk * scale);
		sol.root.position.set(offsetX, offsetY, -8);
		sol.root.visible = expanded < 0.97;
		stars.position.set(Math.sin(yaw) * width * 0.025 + panX * 16, (1 - slope) * 10 + panY * 12, -600);

		for (const w of worlds) {
			const { body, pin, model } = w;
			const [px, py] = narrow ? body.tall : body.wide;
			const x = px * 0.02 - 1,
				y = 1 - py * 0.02;
			const selected = body.id === focus;
			const fx = selected ? 1 : 0;
			w.progress = lerp(w.progress, fx, speed);
			const size =
				body.id === 'Saturn'
					? 0.134
					: body.id === 'Deimos' || body.id === 'Lua' || body.id === 'Kuva Fortress' || body.id === 'Uranus'
						? 0.162
						: body.id === 'Zariman' || body.id === 'Duviri' || body.id === 'Void'
							? 0.172
							: 0.195;
			const detailRadius = Math.min(detailWidth * size, detailHeight * size * 1.62);
			const targetX = selected
				? (detailWidth - width) / 2 - (body.id === 'Deimos' ? 0.18 * detailRadius : 0)
				: gx * (x * cos - y * sin) + offsetX;
			const targetY = selected
				? (height - detailHeight) / 2 + (body.id === 'Deimos' ? 0.12 * detailRadius : 0)
				: gy * (y * cos + x * sin) + offsetY;
			const radius = selected
				? detailRadius * scale
				: unit *
					body.size *
					scale *
					disk *
					(state.current.highlights && !state.current.highlights.has(body.id) ? 0.61 : 1);
			w.x = lerp(w.x, targetX, speed);
			w.y = lerp(w.y, targetY, speed);
			w.radius = lerp(w.radius, radius, speed);
			diff = Math.max(diff, Math.abs(w.x - targetX), Math.abs(w.y - targetY), Math.abs(w.radius - radius));
			model.root.position.set(w.x, w.y, selected ? 800 : 0);
			model.root.scale.setScalar(Math.max(0.001, w.radius));
			const left = w.x + width / 2,
				top = height / 2 - w.y;
			const visible =
				left > -w.radius && left < width + w.radius && top > -w.radius && top < height + w.radius;
			model.root.visible = visible && w.radius > 0.7;
			if (focus) continue;
			const padding = Math.max(5, w.radius + 4);
			const dist = top + padding + 23 > height ? -padding - 18 : padding;
			pin.style.transform = 'translate3d(' + left.toFixed(2) + 'px,' + top.toFixed(2) + 'px,0)';
			pin.style.setProperty('--r', w.radius.toFixed(2) + 'px');
			pin.style.setProperty('--dy', dist.toFixed(1) + 'px');
			pin.hidden = !visible || left < 18 || left > width - 18 || top < 0 || top > height;
		}
		flightPath.place(focus ? [] : (state.current.path ?? []), worlds);
		settled = diff < 0.025;
	}

	function tick(now: number) {
		raf = requestAnimationFrame(tick);
		if (!onScreen || document.hidden) return;
		const next = state.current;
		if (focus !== next.focus) {
			jump = initial || reduced() ? 1 : 0;
			focus = next.focus;
			if (focus) textures.focus(bodies.get(focus));
			reset();
		}
		const calm = reduced();
		if (calm) jump = 1;
		if (!dirty && ((settled && calm) || now - last < 24)) return;
		const dt = Math.min((now - last) / 1000, 0.06);
		last = now;
		if (!calm) time += dt;
		if (!settled || dirty) arrange(initial || calm ? 1 : 1 - Math.exp(-dt * (jump < 0.3 ? 4 : 10)));
		initial = false;
		dirty = false;
		sol.animate(time, 0, 0, 0, 0);
		belt.rotation.z = time * 0.007 + yaw;
		jump = Math.min(1, jump + dt / 0.78);
		streaks.visible = jump < 1;
		if (streaks.visible) {
			const ease = jump * jump;
			streaks.scale.set(width * (0.4 + ease), height * (0.4 + ease), 1);
			streaks.position.set((detailWidth - width) * 0.5, (height - detailHeight) * 0.5, -180);
			streaks.material.opacity = Math.sin(Math.PI * jump) * 0.85;
		}
		flows.update(junctions.links, time);
		flightPath.move(time);
		for (const { model, body, progress, x, y, flare } of worlds) {
			if (!model.root.visible) continue;
			flare.visible = !!next.signals?.has(body.id);
			flare.material.uniforms.clock.value = time + body.wide[0];
			flare.material.uniforms.opacity.value = 1 - progress * 0.3;
			const phase = body.id === 'Deimos' ? next.deimos : body.id === 'Duviri' ? next.duviri : undefined;
			model.animate(
				time,
				spin * progress,
				tilt * progress,
				progress,
				x - panX * width,
				phase,
				y - panY * height
			);
		}
		renderer.render(scene, camera);
	}

	function reset() {
		spin = tilt = yaw = panX = panY = 0;
		scale = zoom = slope = 1;
		settled = false;
		refresh();
	}

	function magnify(factor: number) {
		zoom = clamp(zoom * factor, focus ? 0.64 : 0.8, focus ? 2.15 : 2.5);
		if (zoom <= 1) {
			panX = panY = 0;
		}
		settled = false;
		refresh();
	}
	const pointers = new Map<number, THREE.Vector2>();
	const start = (event: PointerEvent) => {
		if (event.button !== 0) return;
		canvas.setPointerCapture(event.pointerId);
		pointers.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY));
	};
	const move = (event: PointerEvent) => {
		const previous = pointers.get(event.pointerId);
		if (!previous) return;
		const point = new THREE.Vector2(event.clientX, event.clientY);
		const dx = point.x - previous.x,
			dy = point.y - previous.y;
		if (pointers.size === 2) {
			const other = Array.from(pointers.values()).find((v) => v !== previous)!;
			magnify(point.distanceTo(other) / Math.max(1, previous.distanceTo(other)));
		} else if (focus) {
			spin += dx * 0.011;
			tilt = clamp(tilt + dy * 0.009, -1.42, 1.42);
		} else if (zoom > 1.02) {
			const limit = (zoom - 1) * 0.5;
			panX = clamp(panX + dx / width, -limit, limit);
			panY = clamp(panY - dy / height, -limit, limit);
		} else {
			yaw -= (dx / width) * 3;
			slope = clamp(slope + dy / height, 0.54, 1);
		}
		previous.copy(point);
		refresh();
	};
	const end = (e: PointerEvent) => {
		pointers.delete(e.pointerId);
	};
	const wheel = (e: WheelEvent) => {
		if (e.ctrlKey || e.metaKey) return;
		e.preventDefault();
		magnify(Math.exp(-clamp(e.deltaY, -150, 150) * 0.0018));
	};
	const ro = new ResizeObserver(resize);
	ro.observe(host);
	ro.observe(frame);
	const visibility = new IntersectionObserver(([entry]) => {
		onScreen = entry.isIntersecting;
		refresh();
	});
	visibility.observe(host);
	const events = new AbortController();
	const options = { signal: events.signal };
	canvas.addEventListener('pointerdown', start, options);
	canvas.addEventListener('pointermove', move, options);
	canvas.addEventListener('lostpointercapture', end, options);
	canvas.addEventListener('wheel', wheel, { passive: false, ...options });
	canvas.addEventListener('webglcontextlost', failed, options);
	resize();
	tick(performance.now());
	return {
		magnify,
		reset,
		refresh,
		dispose() {
			if (disposed) return;
			disposed = true;
			cancelAnimationFrame(raf);
			events.abort();
			ro.disconnect();
			visibility.disconnect();
			for (const { model } of worlds) model.dispose();
			releaseScene(scene);
			textures.dispose();
			renderer.dispose();
			canvas.remove();
		},
	};
}
