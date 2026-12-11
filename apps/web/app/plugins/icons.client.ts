import { addCollection } from '@iconify/vue';
import iconPacks from '~/assets/icon-packs.json';

export default defineNuxtPlugin(() => {
  for (const collection of Object.values(iconPacks)) {
    addCollection(collection as Parameters<typeof addCollection>[0]);
  }
});
