import arenaBgUrl from '../../assets/arena-bg.webp';
import warriorSprite from '../../assets/sprites/warrior.webp';
import archerSprite from '../../assets/sprites/archer.webp';
import mageSprite from '../../assets/sprites/mage.webp';
import dwarfSprite from '../../assets/sprites/dwarf.webp';
import crossbowmanSprite from '../../assets/sprites/crossbowman.webp';
import demiurgeSprite from '../../assets/sprites/demiurge.webp';
import playerSprite from '../../assets/sprites/player.webp';

import warriorAttackSprite from '../../assets/sprites/warrior-attack.webp';
import archerAttackSprite from '../../assets/sprites/archer-attack.webp';
import mageAttackSprite from '../../assets/sprites/mage-attack.webp';
import dwarfAttackSprite from '../../assets/sprites/dwarf-attack.webp';
import crossbowmanAttackSprite from '../../assets/sprites/crossbowman-attack.webp';
import demiurgeAttackSprite from '../../assets/sprites/demiurge-attack.webp';
import playerAttackSprite from '../../assets/sprites/player-attack.webp';

import warriorPortrait from '../../assets/portraits/warrior.webp';
import archerPortrait from '../../assets/portraits/archer.webp';
import magePortrait from '../../assets/portraits/mage.webp';
import dwarfPortrait from '../../assets/portraits/dwarf.webp';
import crossbowmanPortrait from '../../assets/portraits/crossbowman.webp';
import demiurgePortrait from '../../assets/portraits/demiurge.webp';
import playerPortrait from '../../assets/portraits/player.webp';

const spriteUrls = {
  warrior: warriorSprite,
  archer: archerSprite,
  mage: mageSprite,
  dwarf: dwarfSprite,
  crossbowman: crossbowmanSprite,
  demiurge: demiurgeSprite,
  player: playerSprite,
};

const attackSpriteUrls = {
  warrior: warriorAttackSprite,
  archer: archerAttackSprite,
  mage: mageAttackSprite,
  dwarf: dwarfAttackSprite,
  crossbowman: crossbowmanAttackSprite,
  demiurge: demiurgeAttackSprite,
  player: playerAttackSprite,
};

export function getSpriteUrl(roleKey, pose = 'idle') {
  const source = pose === 'attack' ? attackSpriteUrls : spriteUrls;
  return Object.hasOwn(source, roleKey) ? source[roleKey] : source.player;
}

const portraitUrls = {
  warrior: warriorPortrait,
  archer: archerPortrait,
  mage: magePortrait,
  dwarf: dwarfPortrait,
  crossbowman: crossbowmanPortrait,
  demiurge: demiurgePortrait,
  player: playerPortrait,
};

export function getPortraitUrl(roleKey) {
  return Object.hasOwn(portraitUrls, roleKey) ? portraitUrls[roleKey] : portraitUrls.player;
}

export function createArenaAssetStore(onAssetLoad) {
  const failed = new Set();

  function loadImage(url) {
    const image = new Image();

    image.onload = () => onAssetLoad?.();
    image.onerror = () => failed.add(image);
    image.src = url;

    return image;
  }

  const background = loadImage(arenaBgUrl);
  const idleSprites = new Map(Object.keys(spriteUrls).map((key) => [key, loadImage(getSpriteUrl(key, 'idle'))]));
  const attackSprites = new Map(Object.keys(attackSpriteUrls).map((key) => [key, loadImage(getSpriteUrl(key, 'attack'))]));

  return {
    background,
    getSprite(roleKey, pose = 'idle') {
      const idle = idleSprites.get(roleKey);
      const fallback = idle && !failed.has(idle) ? idle : idleSprites.get('player');

      if (pose === 'attack') {
        const attack = attackSprites.get(roleKey);
        return attack && !failed.has(attack) ? attack : fallback;
      }

      return fallback;
    },
  };
}
