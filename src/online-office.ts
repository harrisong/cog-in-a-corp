import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { joinRoom } from 'trystero';
import { appId, botCount, snapshotAction, validCheckIn, type CheckIn, type OpenCoworker, type RoomMember } from './room-protocol';
import type { OfficeWorld } from './world';
import { ROLES, type Role } from './data';

export function joinOffice(world: OfficeWorld, roomId: string, onMarket: (history: number[]) => void, playerName: () => string, onContact: (text: string) => void, openCoworker: OpenCoworker, onRoster: (members: RoomMember[], selfId: string) => void, career: { progress: () => { role: Role; day: number; completed: string[] } | null; promote: (role: Role) => void; standings: (text: string) => void }) {
  const room = joinRoom({ appId }, roomId);
  // Batch each rigid limb separately so every instance can swing at its joint.
  const template = world.player.group.clone();
  template.position.set(0, 0, 0);
  template.rotation.set(0, 0, 0);
  const joints = [...world.player.legs, ...world.player.arms].map(joint => template.children[world.player.group.children.indexOf(joint)]);
  joints.forEach(joint => joint.rotation.set(0, 0, 0));
  template.updateMatrixWorld(true);
  const batches: THREE.BufferGeometry[][] = Array.from({ length: 5 }, () => []);
  template.traverse(part => {
    if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
    const geometry = part.geometry.clone().applyMatrix4(part.matrixWorld);
    const color = part.material === world.player.shirt ? new THREE.Color('#83bdf5') : part.material.color;
    const colors = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let offset = 0; offset < colors.length; offset += 3) color.toArray(colors, offset);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const joint = joints.indexOf(part.parent!);
    if (joint >= 0) geometry.translate(-joints[joint].position.x, -joints[joint].position.y, -joints[joint].position.z);
    batches[joint + 1].push(geometry);
  });
  const [geometry, ...limbGeometry] = batches.map(parts => {
    const merged = mergeGeometries(parts)!;
    parts.forEach(part => part.dispose());
    return merged;
  });
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  const peers = new Map<string, THREE.InstancedMesh>();
  const jackets = new Map<string, THREE.InstancedMesh>();
  const limbs = new Map<string, THREE.InstancedMesh[]>();
  type Walker = { x: number; z: number; startX: number; startZ: number; angle: number; phase: number };
  const motion = new Map<string, { walkers: Walker[]; received: number; duration: number }>();
  const jacketGeometry = new THREE.BoxGeometry();
  const jacketMaterial = new THREE.MeshStandardMaterial();
  // A long coat, waistcoat, or cropped jacket layered over the base shirt.
  const outfitTransforms = [0.94, 0.57, 0.44].map(height => new THREE.Matrix4().compose(
    new THREE.Vector3(0, 1.45 - height / 2, 0), new THREE.Quaternion(), new THREE.Vector3(0.65, height, 0.38)));
  const outfitMatrix = new THREE.Matrix4();
  const status = document.createElement('output');
  status.style.cssText = 'position:fixed;bottom:0;left:0;z-index:100;padding:.4rem .7rem;background:#111c22;color:white;pointer-events:none';
  document.body.append(status);
  let price: number | undefined;
  const workValues = new Map<string, number>();
  room.makeAction<number[]>('office-work-impact').onMessage((cents, { peerId }) => {
    if (!peers.has(peerId) || !Array.isArray(cents) || cents.length > botCount || !cents.every(n => Number.isSafeInteger(n) && n >= 0)) return;
    workValues.set(peerId, cents.reduce((sum, n) => sum + n, 0) / 100);
    updateStatus();
  });
  room.makeAction<number[]>('office-market').onMessage((history, { peerId }) => {
    if (!peers.has(peerId) || !Array.isArray(history) || !history.length || history.length > 24 || !history.every(n => Number.isFinite(n) && n >= 10)) return;
    price = history[history.length - 1];
    onMarket(history);
    updateStatus();
  });
  const roster = document.createElement('details');
  roster.style.cssText = 'position:fixed;bottom:2rem;left:0;z-index:100;background:#111c22;color:white;padding:.4rem .7rem;max-height:45vh;overflow:auto';
  const summary = document.createElement('summary');
  summary.textContent = 'Coworkers · Check in / Autopilot tasks';
  roster.append(summary);
  document.body.append(roster);
  const contacts = document.createElement('select');
  contacts.setAttribute('aria-label', 'Choose coworker');
  const button = document.createElement('button');
  button.textContent = 'Check in';
  const conversation = document.createElement('p');
  conversation.setAttribute('aria-live', 'polite');
  roster.append(contacts, button, conversation);
  const nearby = document.createElement('button');
  nearby.style.cssText = 'position:fixed;bottom:5rem;left:.5rem;z-index:101';
  nearby.hidden = true;
  document.body.append(nearby);
  const locations = world.onlinePositions;
  let closest: HTMLOptionElement | undefined;
  function contact(option: HTMLOptionElement) {
    if (document.querySelector('dialog[open]') || !playerName()) return;
    option.selected = true;
    roster.open = false;
    const index = Number(option.value), peer = option.dataset.peer!;
    const id = index < 0 ? `online-player-${peer}` : `online-bot-${roomId}-${index}`;
    openCoworker(id, option.text, action => checkIn.request({ index, from: playerName(), action }, { target: peer, timeoutMs: 5000 }));
  }
  nearby.onclick = () => { if (closest) contact(closest); };
  setInterval(() => {
    let distance = 3;
    closest = undefined;
    if (playerName()) for (const option of contacts.options) {
      const position = locations.get(option.dataset.peer!)?.[Math.max(0, Number(option.value))];
      if (!position) continue;
      const d = Math.hypot(position[0] - world.position.x, position[1] - world.position.z);
      if (d < distance) { distance = d; closest = option; }
    }
    nearby.hidden = !closest || roster.open;
    if (closest) nearby.textContent = `E · Check in with ${closest.text}`;
  }, 250);
  window.addEventListener('keydown', event => {
    if (closest && event.code === 'KeyT' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target as HTMLElement).closest('input,select,textarea')) contact(closest);
  });
  const canvas = world.renderer.domElement;
  const ray = new THREE.Raycaster();
  let pressX = 0, pressY = 0;
  canvas.addEventListener('pointerdown', event => { pressX = event.clientX; pressY = event.clientY; });
  canvas.addEventListener('click', event => {
    if (!playerName() || Math.hypot(event.clientX - pressX, event.clientY - pressY) > 5) return;
    const bounds = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(2 * (event.clientX - bounds.left) / bounds.width - 1, 1 - 2 * (event.clientY - bounds.top) / bounds.height), world.camera);
    const hit = ray.intersectObjects([...peers.values(), ...jackets.values(), ...Array.from(limbs.values()).flat()], false)[0];
    if (hit?.instanceId === undefined) return;
    const option = Array.from(contacts.options).find(o => {
      const peer = o.dataset.peer!;
      return Math.max(0, Number(o.value)) === hit.instanceId && (peers.get(peer) === hit.object || jackets.get(peer) === hit.object || limbs.get(peer)?.some(limb => limb === hit.object));
    });
    if (option) contact(option);
  });
  const badge = room.makeAction<string>('office-badge');
  const snapshots = room.makeAction<number[][]>(snapshotAction);
  const checkIn = room.makeAction<CheckIn, string>('check-in', { kind: 'request' });
  const roles = new Map<string, Role[]>();
  const orgRoles = room.makeAction<Role[]>('org-roles');
  let selfId = '@you';
  void room.getSelf().then(self => { selfId = `${self.peerId}/-1`; publishRoster(); });
  function publishRoster() {
    onRoster(Array.from(contacts.options, o => ({ id: `${o.dataset.peer}/${o.value}`, name: o.text, human: o.value === '-1', role: roles.get(o.dataset.peer!)?.[Math.max(0, Number(o.value))] })), selfId);
  }
  orgRoles.onMessage((values, { peerId }) => {
    if (!Array.isArray(values) || values.length > botCount || !values.every(v => Object.hasOwn(ROLES, v))) return;
    const old = roles.get(peerId);
    if (old?.length === values.length && old.every((v, i) => v === values[i])) return;
    roles.set(peerId, values);
    publishRoster();
  });
  function setContacts(peerId: string, labels: string[], human = false) {
    const current = Array.from(contacts.options).filter(o => o.dataset.peer === peerId);
    if (current.length === labels.length && current.every((o, i) => o.text === labels[i])) return;
    current.forEach(o => o.remove());
    labels.forEach((name, i) => {
      const option = new Option(name, String(human ? -1 : i));
      option.dataset.peer = peerId;
      contacts.add(option);
    });
    publishRoster();
  }
  badge.onMessage((name, { peerId }) => {
    if (typeof name === 'string' && name.length <= 24) setContacts(peerId, name ? [name] : [], true);
  });
  let wasActive = false;
  setInterval(() => {
    const name = playerName();
    if (name || wasActive) {
      void badge.send(name).catch(console.error);
      void snapshots.send(name ? [[world.position.x, world.position.z]] : []).catch(console.error);
    }
    wasActive = !!name;
  }, 500);
  checkIn.onRequest(message => {
    const name = playerName();
    if (!name || !validCheckIn(message) || message.index !== -1) return '';
    conversation.textContent = `${message.from} checked in with you.`;
    onContact(conversation.textContent);
    return `${name}: Thanks for checking in!`;
  });
  button.onclick = async () => {
    const target = contacts.selectedOptions[0];
    const from = playerName();
    if (!from || !target) { conversation.textContent = 'Start an office shift and select a coworker.'; return; }
    button.disabled = true;
    conversation.textContent = `Contacting ${target.text}…`;
    try {
      const reply = await checkIn.request({ index: Number(target.value), from }, { target: target.dataset.peer!, timeoutMs: 5000 });
      conversation.textContent = typeof reply === 'string' && reply ? reply.slice(0, 250) : 'Coworker unavailable.';
      if (typeof reply === 'string' && reply) onContact(conversation.textContent);
    } catch { conversation.textContent = 'No reply. Try checking in again.'; }
    finally { button.disabled = false; }
  };
  const lists = new Map<string, HTMLElement>();
  const progress = room.makeAction<{ role: Role; day: number; completed: string[] }>('career-progress');
  setInterval(() => {
    const p = career.progress();
    if (playerName() && p) orgRoles.send([p.role]).catch(console.error);
    if (playerName() && p && lists.size) progress.send(p, { target: [...lists.keys()] }).catch(console.error);
  }, 2000);
  room.makeAction<Role>('career-award').onMessage((role, { peerId }) => {
    if (lists.has(peerId) && Object.hasOwn(ROLES, role)) career.promote(role);
  });
  room.makeAction<string>('career-standings').onMessage((text, { peerId }) => {
    if (lists.has(peerId) && typeof text === 'string' && text.length < 500) career.standings(text);
  });
  room.makeAction<string[]>('office-tasks').onMessage((tasks, { peerId }) => {
    if (!Array.isArray(tasks) || tasks.length > botCount || !tasks.every(t => typeof t === 'string' && t.length <= 200)) return;
    setContacts(peerId, tasks.map((_, i) => `Autopilot ${i + 1}`));
    const list = lists.get(peerId) ?? document.createElement('div');
    list.style.whiteSpace = 'pre-line';
    list.textContent = tasks.map((task, i) => `Autopilot ${i + 1}: ${task}`).join('\n');
    if (!lists.has(peerId)) { lists.set(peerId, list); roster.append(list); }
  });
  function updateStatus() {
    const count = Array.from(peers.values()).reduce((sum, mesh) => sum + mesh.count, 0);
    status.textContent = `Room: ${roomId} · ${count ? `${count} online players` : 'Waiting for players'}`;
    if (count && price !== undefined) status.textContent += ` · Room stock $${price.toFixed(2)}`;
    if (workValues.size) status.textContent += ` · Bot work +$${[...workValues.values()].reduce((sum, n) => sum + n, 0).toFixed(2)}/share`;
  }
  updateStatus();
  const matrix = new THREE.Matrix4();
  snapshots.onMessage((positions, { peerId }) => {
    if (!Array.isArray(positions) || positions.length > botCount || !positions.every(p => Array.isArray(p) && p.length === 2 && p.every(n => Number.isFinite(n) && Math.abs(n) < 30))) return;
    let mesh = peers.get(peerId);
    locations.set(peerId, positions);
    if (!mesh) {
      mesh = new THREE.InstancedMesh(geometry, material, botCount);
      peers.set(peerId, mesh);
      world.addOfficeCrowd(mesh);
      limbs.set(peerId, limbGeometry.map(g => {
        const limb = new THREE.InstancedMesh(g, material, botCount);
        world.addOfficeCrowd(limb);
        return limb;
      }));
      const jacketsMesh = new THREE.InstancedMesh(jacketGeometry, jacketMaterial, botCount);
      for (let i = 0; i < botCount; i++) jacketsMesh.setColorAt(i, new THREE.Color().setHSL((i * 0.618034) % 1, 0.42 + (i % 4) * 0.1, 0.32 + (i % 5) * 0.07));
      jackets.set(peerId, jacketsMesh);
      world.addOfficeCrowd(jacketsMesh);
    }
    const clothing = jackets.get(peerId)!;
    clothing.count = positions.length;
    mesh.count = positions.length;
    limbs.get(peerId)!.forEach(limb => { limb.count = positions.length; });
    updateStatus();
    const now = performance.now(), previous = motion.get(peerId);
    const walkers = positions.map(([x, z], i) => {
      const walker = previous?.walkers[i] ?? { x, z, startX: x, startZ: z, angle: 0, phase: i };
      walker.startX = walker.x; walker.startZ = walker.z;
      if (Math.hypot(x - walker.x, z - walker.z) > 0.01) walker.angle = Math.atan2(x - walker.x, z - walker.z);
      return walker;
    });
    motion.set(peerId, { walkers, received: now, duration: Math.max(100, Math.min(500, now - (previous?.received ?? now))) });
  });
  const localLimb = new THREE.Matrix4();
  function animateCrowd(now: number) {
    for (const [peer, frame] of motion) {
      const body = peers.get(peer)!, clothing = jackets.get(peer)!, limbsOfPeer = limbs.get(peer)!;
      const progress = Math.min(1, Math.max(0, (now - frame.received) / frame.duration));
      const targets = locations.get(peer)!;
      frame.walkers.forEach((w, i) => {
        const [tx, tz] = targets[i];
        const x = w.startX + progress * (tx - w.startX), z = w.startZ + progress * (tz - w.startZ);
        w.phase += Math.hypot(x - w.x, z - w.z) * 5;
        w.x = x; w.z = z;
        const swing = progress < 1 && Math.hypot(tx - w.startX, tz - w.startZ) > 0.015 ? Math.sin(w.phase) : 0;
        matrix.makeRotationY(w.angle).setPosition(x, Math.abs(swing) * 0.07, z);
        body.setMatrixAt(i, matrix);
        clothing.setMatrixAt(i, outfitMatrix.multiplyMatrices(matrix, outfitTransforms[i % 3]));
        limbsOfPeer.forEach((limb, j) => {
          const amplitude = j < 2 ? 0.5 : -0.45;
          localLimb.makeRotationX(swing * amplitude * (j % 2 ? -1 : 1)).setPosition(joints[j].position);
          limb.setMatrixAt(i, localLimb.premultiply(matrix));
        });
      });
      for (const batch of [body, clothing, ...limbsOfPeer]) {
        batch.instanceMatrix.needsUpdate = true;
        // Fixed office-wide bound avoids rescanning the crowd every frame.
        batch.boundingSphere ??= new THREE.Sphere(new THREE.Vector3(), 40);
      }
    }
    requestAnimationFrame(animateCrowd);
  }
  requestAnimationFrame(animateCrowd);
  room.onPeerLeave(({ peerId }) => {
    workValues.delete(peerId);
    roles.delete(peerId);
    setContacts(peerId, []);
    locations.delete(peerId);
    motion.delete(peerId);
    limbs.get(peerId)?.forEach(limb => { limb.removeFromParent(); limb.dispose(); });
    limbs.delete(peerId);
    lists.get(peerId)?.remove(); lists.delete(peerId);
    const mesh = peers.get(peerId);
    if (mesh) { mesh.removeFromParent(); mesh.dispose(); peers.delete(peerId); }
    const clothing = jackets.get(peerId);
    if (clothing) { clothing.removeFromParent(); clothing.dispose(); jackets.delete(peerId); }
    updateStatus();
  });
  return () => {
    if (!closest?.isConnected || !playerName()) return false;
    contact(closest);
    return true;
  };
}
