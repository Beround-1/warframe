import * as THREE from 'three';
import { withBase } from '../../utils/url';
import type { Destination } from './origin';

const vertex = /* glsl */ `
	varying vec2 tex;
	varying vec3 N;
	varying vec3 pos;
	void main(){
		tex = uv;
		N = normalize(normalMatrix * normal);
		pos = position;
		gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
	}
`;

// The atlas renders directly to the sRGB drawing buffer. Uniform colours and
// source maps below are display values, including on the night side.
const surface = /* glsl */ `
	varying vec2 tex;
	varying vec3 N;
	varying vec3 pos;
	uniform sampler2D terrain, relief, water, clouds, night;
	uniform vec3 tint, rim, key;
	uniform float time;
	uniform bool loaded;

	float hash(vec3 p) {
		p=fract(p*.1031);
		p+=dot(p,p.yzx+33.33);
		return fract((p.x+p.y)*p.z);
	}
	float noise(vec3 p){
		vec3 i=floor(p), f=fract(p);
		f=f*f*(3.-2.*f);
		return mix(
			mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
			mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1)),f.x),f.y),
			f.z);
	}
	void main(){
		vec3 n=normalize(N);
		vec3 albedo=loaded ? texture2D(terrain,tex).rgb * tint : mix(rim,vec3(.6),.4);
		float limb=1.-max(0.,n.z);
		#ifdef SOL
			float dust=noise(26.*pos+time*.08);
			float fire=albedo.g*.86 + dust*.38 + noise(pos*92.)*.16;
			gl_FragColor=vec4(mix(vec3(1.,.35,.035),vec3(1.,1.,.89),smoothstep(.18,.94,fire))+pow(limb,1.6)*vec3(.4,.58,.84),1.);
			return;
		#endif
		vec3 light=normalize(key);
		float sun=dot(n,light);
		float edge=pow(limb,3.);
		float backlight=clamp(.2+sun*.8,.08,1.);
		vec3 glow=vec3(0.);
		#ifdef EARTH
			vec3 tangent=normalize(cross(vec3(0,1,0),n));
			vec3 bump=texture2D(relief,tex).rgb*2.-1.;
			n=normalize(n+.28*(tangent*bump.x+cross(n,tangent)*bump.y));
			float sea=texture2D(water,tex).r;
			float spec=pow(max(0.,dot(n,normalize(light+vec3(0,0,1)))),34.);
			albedo=mix(albedo*vec3(1.24,1.1,1.),vec3(.025,.17,.41)+albedo*.85,sea*.86);
			vec2 cloudUV=vec2(fract(tex.x-time*.002),tex.y);
			float cloud=texture2D(clouds,cloudUV).r;
			albedo*=1.-.32*texture2D(clouds,cloudUV+vec2(.002,.004)).r;
			albedo=mix(albedo+spec*sea*vec3(.49,.55,.62),vec3(1.,.99,.97),min(1.,cloud*1.26));
			glow=texture2D(night,tex).rgb*(1.-smoothstep(-.48,.16,sun))*.92;
			glow+=vec3(.02,.14,.26)*pow(limb,1.35);
		#elif defined(VENUS)
			float swirl=noise(vec3(pos.x*5.5+time*.015,pos.y*12.,pos.z*5.5-time*.012));
			float wisp=noise(vec3(pos.x*14.+swirl*2.4,pos.y*22.,pos.z*14.));
			albedo=mix(albedo*vec3(.92,.85,.74),vec3(.98,.92,.80)*albedo*1.12,smoothstep(.25,.82,wisp));
			float polar=smoothstep(.68,.95,abs(pos.y));
			glow=mix(vec3(0.),vec3(.34,.74,.92)*polar*.34,polar);
		#elif defined(MARS)
			float canyon=abs(noise(pos*14.)-.5);
			float frost=smoothstep(.82,.97,abs(pos.y)+noise(pos*9.)*.06);
			albedo*=mix(.74,1.12,smoothstep(.04,.28,canyon));
			albedo=mix(albedo,vec3(.88,.91,.96),frost*.48);
		#elif defined(INFESTED) || defined(FRAGMENT)
			vec3 p=pos*4.8;
			float veins=noise(p*2.)*.29+noise(p*3.8)*.13+noise(p*9.)*.05;
			float cracks=abs(noise(p+veins*1.8)-.48+veins*.13);
			float seam=1.-smoothstep(.004,.029,cracks);
			#ifdef INFESTED
				albedo=albedo*vec3(.92,.54,.44)*(.30+veins*2.8);
				float molten=1.-smoothstep(.01,.12,cracks);
				glow = rim*(seam*.88+molten*.48)*(.4+veins*1.9) + rim*pow(veins*2.,5.)*.82;
			#else
				glow=rim*(seam*.85+pow(seam,2.)*.35);
				albedo*=smoothstep(.0,.065,cracks)*.85+.15;
			#endif
		#elif defined(GIANT)
			float storm=noise(vec3(pos.x*8.,pos.y*95.,pos.z*8.));
			albedo*=.90+.17*storm;
		#else
			float grit=noise(pos*95.);
			albedo*=.83+grit*.34;
		#endif
		float lightSide=smoothstep(-.25,.46,dot(n,light));
		vec3 dusk=vec3(.092,.14,.22)+rim*.06;
		vec3 day=vec3(1.04,1.01,.995)*(.68+.41*max(0.,dot(n,light)));
		vec3 result=albedo*mix(dusk,day,lightSide)+glow;
		result+=rim*(edge*(.34+backlight)+.19*backlight*pow(limb,1.4));
		result+=vec3(.68,.86,1.)*pow(limb,9.)*backlight;
		gl_FragColor=vec4(result,1.);
	}
`;

const corona = /* glsl */ `
	varying vec2 tex;
	uniform vec3 tint;
	uniform float time;
	void main(){
		vec2 p=(tex-.5)*2.;
		float r=length(p);
		float a=atan(p.y,p.x);
		float fade=1.-smoothstep(.62,1.,r);
		#ifdef SOL
			float rays= .65+.22*sin(47.*a+time*.09)+.13*cos(77.*a-time*.14);
			float d=max(0.,r-.117);
			float plasma=exp(-d*30.)*.95+exp(-d*6.)*.38*rays+exp(-d*3.)*.13;
			float flare=exp(-abs(p.y)*210.)*pow(1.-abs(p.x),1.9);
			vec3 c=vec3(1.,.45,.11)*plasma+vec3(1.,.75,.36)*(flare*.85+exp(-d*53.));
		#elif defined(PORTAL)
			float portalFade=1.-smoothstep(.46,.96,r);
			float phase=a*3.+r*12.-time*.38;
			float dust=sin(phase)+.5*sin(phase*3.+p.y*7.)+.28*cos(77.*r-a*7.+time*.4);
			float twist=phase+1.4*sin(phase*1.7+time*.18)+r*18.;
			float filaments=.5+.5*cos(twist*7.+dust*6.);
			float silk=pow(filaments,5.)*exp(-r*3.4);
			float ripple=exp(-abs(r-.34-.03*dust)*12.);
			float wisps=.48+.35*sin(phase+.1)+.16*sin(18.*a+8.*r-time*.31);
			float core=exp(-r*6.8);
			float streak=exp(-abs(p.y)*110.)*pow(1.-abs(p.x),2.6)*.52;
			vec3 c=(tint*(ripple*(.32+.62*wisps)+silk*.58+core*.85+exp(-r*3.2)*.26)+vec3(.82,.95,1.)*(streak+core*.54+ripple*.38*wisps))*portalFade;
		#else
			float d=max(0.,r-.739);
			vec3 c=tint*(exp(-d*50.)*.44+exp(-d*14.)*.14)*(.64+.24*p.y);
		#endif
		vec3 glow=c*fade;
		gl_FragColor=vec4(glow,max(glow.r,max(glow.g,glow.b)));
	}
`;

export function displayColor(hex: string) {
	return new THREE.Color(hex).convertLinearToSRGB();
}

export function halo(color: string, kind: 'sol' | 'portal' | 'rim') {
	const material = new THREE.ShaderMaterial({
		vertexShader: vertex,
		fragmentShader: corona,
		defines: { [kind.toUpperCase()]: 1 },
		uniforms: { tint: { value: displayColor(color) }, time: { value: 0 } },
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		premultipliedAlpha: true,
	});
	const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
	plane.position.z = -1.08;
	plane.scale.setScalar(kind === 'sol' ? 8.5 : kind === 'portal' ? 2.15 : 1.35);
	return plane;
}

export function atlasTextures(refresh: () => void) {
	const loader = new THREE.TextureLoader();
	const cache = new Map<string, THREE.Texture>();
	const closeups = new Map<string, THREE.Texture>();
	function load(path: string) {
		const tex = loader.load(withBase('/textures/' + path), refresh);
		tex.wrapS = THREE.RepeatWrapping;
		return tex;
	}
	function map(name: string) {
		const high = closeups.get(name);
		if (high?.image) return high;
		const path = name.includes('.') ? name : 'origin/' + (name === 'sun' ? '' : 'overview/') + name + '.webp';
		let texture = cache.get(path);
		if (!texture) {
			texture = load(path);
			cache.set(path, texture);
		}
		return texture;
	}
	// Keep a low-resolution globe ready during travel. Only the selected
	// destination and its neighbour in memory need large surface maps.
	function focus(body?: Destination) {
		if (!body?.map) return;
		const names = [body.map];
		if (body.id === 'Earth') names.push('earth_normal', 'earth_clouds', 'earth_specular');
		for (const name of names) {
			const tex = closeups.get(name) ?? load('origin/' + name + '.webp');
			closeups.delete(name);
			closeups.set(name, tex);
		}
		while (closeups.size > 5) {
			const first = closeups.keys().next().value!;
			closeups.get(first)!.dispose();
			closeups.delete(first);
		}
	}
	return {
		map,
		focus,
		dispose() {
			for (const set of [cache, closeups]) {
				set.forEach((texture) => texture.dispose());
				set.clear();
			}
		},
	};
}

export function globeMaterial(body: Destination | null, textures: ReturnType<typeof atlasTextures>) {
	const feature = !body
		? 'SOL'
		: ((
				{
					Earth: 'EARTH',
					Venus: 'VENUS',
					Mars: 'MARS',
					Deimos: 'INFESTED',
					Eris: 'INFESTED',
					Lua: 'FRAGMENT',
					'Kuva Fortress': 'FRAGMENT',
					Jupiter: 'GIANT',
					Neptune: 'GIANT',
					Uranus: 'GIANT',
					Saturn: 'GIANT',
				} as Record<string, string>
			)[body.id] ?? 'ROCK');
	const { map } = textures;
	const name = body?.map ?? 'sun';
	const material = new THREE.ShaderMaterial({
		vertexShader: vertex,
		fragmentShader: surface,
		defines: { [feature]: 1 },
		uniforms: {
			time: { value: 0 },
			rim: { value: displayColor(body?.rim ?? '#ff9922') },
			tint: { value: displayColor(body?.tint ?? '#ffffff') },
			key: { value: new THREE.Vector3(-0.8, 0.52, 0.43) },
			terrain: { value: map(name) },
			loaded: { value: false },
			...(feature === 'EARTH'
				? {
						clouds: { value: map('earth_clouds') },
						relief: { value: map('earth_normal') },
						water: { value: map('earth_specular') },
						night: { value: map('planets/earth_night.jpg') },
					}
				: {}),
		},
	});
	material.onBeforeRender = () => {
		const u = material.uniforms;
		u.terrain.value = map(name);
		u.loaded.value = !!u.terrain.value.image;
		if (feature === 'EARTH') {
			u.clouds.value = map('earth_clouds');
			u.water.value = map('earth_specular');
			u.relief.value = map('earth_normal');
		}
	};
	return material;
}
