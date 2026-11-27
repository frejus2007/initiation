"use client";

/* Scène 3D de fond (modèle GLB « Acte0 ») — reprise de l'esprit beninctf.

   Couche la plus profonde du site : un canvas WebGL fixe, derrière les halos,
   la pluie de bits et le contenu. Le modèle tourne lentement, éclairé bleu
   (marque) avec un liseré rouge.

   Sobriété et data : on ne charge RIEN (ni les 13 Mo du modèle, ni Three.js,
   qui est importé dynamiquement) tant que l'appareil ne passe pas les gardes —
   desktop, pointeur fin, écran large, pas de mode éco-données, WebGL dispo.
   Les mobiles et les PC modestes gardent simplement le fond 2D existant.

   « Réduire les animations » ne masque PLUS la scène : on l'affiche alors figée
   (pas de rotation ni de parallaxe), ce qui respecte la préférence tout en
   gardant le décor 3D. */

import { useEffect, useRef } from "react";

function capable(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  const mm = window.matchMedia;
  // NB : on ne bloque plus sur « prefers-reduced-motion » — la scène s'affiche
  // alors figée (voir `reduced` plus bas), elle ne disparaît pas.
  if (mm("(hover: none)").matches || mm("(pointer: coarse)").matches) return false;
  if (window.innerWidth < 1024) return false;
  // Connexion : on épargne un mode éco-données explicite et la 2G. On ne bloque
  // plus la 3G : Chrome desktop l'annonce parfois à tort sur une bonne ligne.
  const conn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn) {
    if (conn.saveData) return false;
    if (typeof conn.effectiveType === "string" && /(^|\b)(slow-2g|2g)$/.test(conn.effectiveType)) return false;
  }
  try {
    const cv = document.createElement("canvas");
    if (!(cv.getContext("webgl2") || cv.getContext("webgl"))) return false;
  } catch { return false; }
  return true;
}

export function Scene3D() {
  const host = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // `?force3d` force l'affichage (prévisualisation / test), en ne gardant que
    // le test WebGL — pratique pour voir la scène sur un appareil normalement
    // exclu. Sans ce paramètre, les gardes habituelles s'appliquent.
    const forced = typeof location !== "undefined" && new URLSearchParams(location.search).has("force3d");
    if (!forced && !capable()) return;
    const mount = host.current;
    if (!mount) return;

    let disposed = false;
    let raf = 0;
    // Références capturées pour le nettoyage.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let renderer: any, scene: any, camera: any, model: any;
    let onResize: (() => void) | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let onPointer: ((e: any) => void) | null = null;

    const run = async () => {
      const THREE = await import("three");
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (disposed || !mount) return;

      // « Réduire les animations » : on garde le décor mais figé — aucune
      // rotation, aucun suivi de la souris, aucune boucle rAF continue.
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      try {
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
      } catch { return; }      // WebGL indisponible : on abandonne, le fond 2D reste
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      mount.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 100);
      camera.position.set(0, 0, 3.2);

      // Carte d'environnement : indispensable pour qu'un matériau métallique
      // (ce modèle l'est à 100 %) ait quelque chose à refléter — sinon il reste
      // noir. RoomEnvironment donne des reflets neutres et doux.
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      // Lumières colorées pour teinter les reflets dans l'esprit de la marque.
      scene.add(new THREE.AmbientLight(0x90a8ff, 0.4));
      const key = new THREE.DirectionalLight(0x8ab4ff, 2.6); key.position.set(3, 2.5, 4); scene.add(key);
      const rim = new THREE.DirectionalLight(0xff5a5a, 1.3); rim.position.set(-4, -1, -2.5); scene.add(rim);
      const fill = new THREE.DirectionalLight(0xffffff, 0.6); fill.position.set(0, 3, -4); scene.add(fill);

      new GLTFLoader().load(
        "/acte0.glb",
        (gltf) => {
          if (disposed) { return; }
          const obj = gltf.scene;
          const box = new THREE.Box3().setFromObject(obj);
          const size = new THREE.Vector3(); box.getSize(size);
          const center = new THREE.Vector3(); box.getCenter(center);
          obj.position.sub(center);                   // centre la géométrie dans le pivot
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          // Pivot : on anime le groupe (rotation/position), la géométrie reste
          // centrée dedans — placement et parallaxe restent indépendants.
          model = new THREE.Group();
          model.add(obj);
          model.scale.setScalar(2.2 / maxDim);
          // Décalé à droite et un peu haut : respire à côté du héros centré.
          model.position.set(0.9, 0.15, 0);
          model.rotation.x = 0.12;
          scene.add(model);
          mount.style.opacity = "0.6";
          // Mouvement figé : la boucle ne tourne pas, on peint une seule image
          // une fois le modèle prêt.
          if (reduced && renderer) renderer.render(scene, camera);
        },
        undefined,
        () => { /* échec silencieux : le fond 2D reste */ },
      );

      // Suivi de la souris : cible (tgt) posée par le pointeur, valeur lissée
      // (cur) appliquée dans la boucle pour un mouvement souple, par-dessus la
      // rotation automatique. L'écouteur est sur window : le canvas est en
      // dessous (pointer-events:none) mais tout le mouvement de souris remonte.
      const tgt = { x: 0, y: 0 };
      const cur = { x: 0, y: 0 };
      const BASE_X = 0.12;
      let spin = 0;
      onPointer = (e) => {
        tgt.x = (e.clientX / window.innerWidth) - 0.5;   // -0.5 … 0.5
        tgt.y = (e.clientY / window.innerHeight) - 0.5;
      };
      if (!reduced) window.addEventListener("pointermove", onPointer, { passive: true });

      const clock = new THREE.Clock();
      const loop = () => {
        raf = requestAnimationFrame(loop);
        if (document.hidden) return;                  // pas de calcul onglet caché
        const dt = clock.getDelta();
        spin += dt * 0.14;                            // rotation lente continue
        // lissage exponentiel vers la position du pointeur
        const ease = 1 - Math.pow(0.001, dt);
        cur.x += (tgt.x - cur.x) * ease;
        cur.y += (tgt.y - cur.y) * ease;
        if (model) {
          model.rotation.y = spin + cur.x * 0.6;       // la souris oriente à g/d
          model.rotation.x = BASE_X + cur.y * 0.4;     // … et de haut en bas
          model.position.x = 0.9 + cur.x * 0.25;       // léger glissement (parallaxe)
          model.position.y = 0.15 - cur.y * 0.2;
        }
        renderer.render(scene, camera);
      };
      // Mouvement permis → boucle continue ; sinon rien, on a peint une image fixe.
      if (!reduced) loop();

      onResize = () => {
        if (!renderer || !camera) return;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        if (reduced) renderer.render(scene, camera);   // re-peint l'image fixe
      };
      window.addEventListener("resize", onResize);
    };

    // Différé jusqu'à ce que le navigateur soit inactif : ne gêne pas le rendu initial.
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    // En mode preview (force3d) on lance tout de suite ; sinon on diffère à l'inactivité.
    const timer = forced
      ? (window.setTimeout(run, 0) as unknown as number)
      : (ric ? ric(run, { timeout: 2500 }) : (window.setTimeout(run, 600) as unknown as number));

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      if (onResize) window.removeEventListener("resize", onResize);
      if (onPointer) window.removeEventListener("pointermove", onPointer);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (model) model.traverse((o: any) => {
        o.geometry?.dispose?.();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        mats.forEach((m: any) => {
          for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose?.(); }
          m.dispose?.();
        });
      });
      if (renderer) { renderer.dispose?.(); renderer.forceContextLoss?.(); renderer.domElement?.remove(); }
      const cr = (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (cr && typeof timer === "number") cr(timer);
    };
  }, []);

  return (
    <div
      ref={host}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 opacity-0 transition-opacity duration-[1200ms] ease-out"
    />
  );
}
