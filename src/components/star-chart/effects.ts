import * as T from 'three';
import { randomSequence } from './bodies';

export function rift() {
	const mat = new T.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: T.AdditiveBlending,
		uniforms: { clock: { value: 0 }, opacity: { value: 1 } },
		vertexShader: `varying vec2 v;
 void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
		fragmentShader: `varying vec2 v;uniform float clock,opacity;
 void main(){
 float r=length(v);
 float a=atan(v.y,v.x);
 float t=clock*.8;
 float wave=.025*sin(7.*a+t*3.)+.015*sin(12.*a-t*2.)+.01*sin(21.*a+t);
 float d=abs(r-.73-wave);
 float arc=pow(.5+.5*sin(3.*a-t*3.+r*10.),2.);
 float light=(.23+.77*arc)*(.95*exp(-d*72.)+.52*exp(-d*13.));
 vec3 c=mix(vec3(.51,.24,1.),vec3(1.,.77,.32),.5+.5*cos(a*2.+t));
 gl_FragColor=vec4(c+light*.43,opacity*light);
 }`,
	});
	return new T.Mesh(new T.PlaneGeometry(3.25, 3.25), mat);
}

export function transit() {
	const rng = randomSequence(369);
	const starts: number[] = [],
		colors: number[] = [];
	for (let i = 0; i < 490; i++) {
		const a = rng() * Math.PI * 2,
			r = 0.04 + rng() ** 1.6;
		for (const end of [0, 1]) {
			const radius = r * (1 + end * (0.04 + rng() * 0.34));
			starts.push(radius * Math.cos(a), radius * Math.sin(a), 0);
			colors.push(...(end ? [0.8, 0.92, 1] : [0.02, 0.12, 0.3]));
		}
	}
	const g = new T.BufferGeometry();
	g.setAttribute('position', new T.Float32BufferAttribute(starts, 3));
	g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
	const trails = new T.LineSegments(
		g,
		new T.LineBasicMaterial({
			transparent: true,
			vertexColors: true,
			blending: T.AdditiveBlending,
			depthWrite: false,
		})
	);
	trails.position.z = -180;
	trails.visible = false;
	return trails;
}

export function traffic(count: number) {
	const points = new T.BufferGeometry();
	const coords = new T.BufferAttribute(new Float32Array(count * 3), 3);
	points.setAttribute('position', coords);
	const sparks = new T.Points(
		points,
		new T.PointsMaterial({
			size: 3.1,
			sizeAttenuation: false,
			color: 0x9ceaff,
			transparent: true,
			depthWrite: false,
		})
	);
	sparks.frustumCulled = false;
	return {
		sparks,
		update(lines: T.LineSegments, time: number) {
			const data = lines.geometry.attributes.position.array;
			sparks.visible = lines.visible;
			sparks.position.copy(lines.position);
			if (!sparks.visible) return;
			for (let i = 0; i < count; i++) {
				const t = (time * (0.08 + (i % 4) * 0.02) + i * 0.618) % 1;
				for (let j = 0; j < 3; j++)
					coords.array[3 * i + j] = T.MathUtils.lerp(data[i * 6 + j], data[i * 6 + 3 + j], t);
			}
			coords.needsUpdate = true;
		},
	};
}
