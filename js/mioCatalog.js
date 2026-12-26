import * as THREE from 'three';
import { getFloorElevation } from './floorplan.js';
import { createTextileMaterial, getRugTextures, scaleBoxMetricUVs } from './textures.js';

export const MIO_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'sofa', label: 'Sofas & Chairs' },
  { id: 'dining', label: 'Tables & Desks' },
  { id: 'bed', label: 'Beds' },
  { id: 'storage', label: 'Storage & TV' },
  { id: 'rug', label: 'Rugs' },
  { id: 'lighting', label: 'Lamps & Lighting' },
  { id: 'decor', label: 'Plants & TV' },
];

export const MIO_CATALOG = [
  // --- SOFAS & ARMCHAIRS ---
  {
    id: 'madison-3',
    name: 'Madison 3-sits Soffa',
    series: 'Madison',
    category: 'sofa',
    w: 2.26,
    d: 1.02,
    h: 0.84,
    shape: 'rect',
    modelType: 'sofa',
    walkable: false,
    priceSek: 12995,
    finishes: [
      { name: 'Sand Beige', hex: '#d3c8b8', legHex: '#3b2d22' },
      { name: 'Warm Grey', hex: '#8e8d89', legHex: '#2c241e' },
      { name: 'Forest Green', hex: '#435b4e', legHex: '#2b241d' },
      { name: 'Dark Charcoal', hex: '#44464a', legHex: '#1f1f22' },
    ],
  },
  {
    id: 'sitdown-divan',
    name: 'Sit Down 3-sits Divan',
    series: 'Sit Down',
    category: 'sofa',
    w: 2.87,
    d: 2.05,
    h: 0.89,
    shape: 'divan_r',
    modelType: 'divan',
    walkable: false,
    priceSek: 15995,
    finishes: [
      { name: 'Linen Greige', hex: '#c8bfb0', legHex: '#8d6e4e' },
      { name: 'Light Grey', hex: '#9fa2a4', legHex: '#2a2a2d' },
      { name: 'Deep Navy', hex: '#37485e', legHex: '#2a241e' },
      { name: 'Rust Terracotta', hex: '#9b5944', legHex: '#2c221b' },
    ],
  },
  {
    id: 'nevada-3',
    name: 'Nevada 3-sits Soffa',
    series: 'Nevada',
    category: 'sofa',
    w: 2.22,
    d: 0.92,
    h: 0.80,
    shape: 'rect',
    modelType: 'sofa',
    walkable: false,
    priceSek: 11995,
    finishes: [
      { name: 'Graphite', hex: '#55585c', legHex: '#232325' },
      { name: 'Beige', hex: '#cfc5b4', legHex: '#7d5f41' },
      { name: 'Olive', hex: '#6c7258', legHex: '#232325' },
    ],
  },
  {
    id: 'nevada-divan-right',
    name: 'Nevada 3-sits Divan (Höger)',
    series: 'Nevada Divan',
    category: 'sofa',
    w: 2.94,
    d: 1.96,
    h: 0.80,
    shape: 'divan_l',
    modelType: 'divan_right',
    walkable: false,
    priceSek: 14995,
    finishes: [
      { name: 'Graphite', hex: '#55585c', legHex: '#232325' },
      { name: 'Sand Beige', hex: '#cfc5b4', legHex: '#7d5f41' },
      { name: 'Light Grey', hex: '#9fa2a4', legHex: '#232325' },
      { name: 'Olive', hex: '#6c7258', legHex: '#232325' },
    ],
  },
  {
    id: 'timeout-chair',
    name: 'Timeout Fåtölj & Fotpall',
    series: 'Timeout',
    category: 'sofa',
    w: 0.80,
    d: 1.32,
    h: 1.09,
    shape: 'rect',
    modelType: 'armchair_ottoman',
    walkable: false,
    priceSek: 18995,
    finishes: [
      { name: 'Cognac Leather', hex: '#9d5a33', legHex: '#b89468' },
      { name: 'Black Leather', hex: '#2a2b2e', legHex: '#b89468' },
      { name: 'Sheepskin Off-White', hex: '#e7e1d5', legHex: '#8c6945' },
    ],
  },
  {
    id: 'madison-chair',
    name: 'Madison Fåtölj',
    series: 'Madison',
    category: 'sofa',
    w: 1.28,
    d: 1.12,
    h: 0.84,
    shape: 'rect',
    modelType: 'sofa',
    walkable: false,
    priceSek: 7495,
    finishes: [
      { name: 'Sand Beige', hex: '#d3c8b8', legHex: '#3b2d22' },
      { name: 'Warm Grey', hex: '#8e8d89', legHex: '#2c241e' },
      { name: 'Forest Green', hex: '#435b4e', legHex: '#2b241d' },
    ],
  },

  // --- TABLES & DINING ---
  {
    id: 'lindholm-dining-240',
    brand: 'Mio',
    name: 'Lindholm Matsalsbord 240×105',
    series: 'Lindholm',
    keywords: 'lindholm sekelskifte matsalsbord 240 walnut oak pedestal dining table',
    category: 'dining',
    w: 2.40,
    d: 1.05,
    h: 0.75,
    shape: 'rect',
    modelType: 'pedestal_dining_table',
    walkable: false,
    priceSek: 12995,
    finishes: [
      { name: 'Smoked Walnut / Brass', hex: '#61432f', legHex: '#4f3524' },
      { name: 'Warm Oiled Oak / Brass', hex: '#b58b57', legHex: '#9c7445' },
      { name: 'Matte Espresso Ash / Brass', hex: '#312c29', legHex: '#25211e' },
      { name: 'Whitewashed Oak', hex: '#cfb593', legHex: '#b89e7c' },
    ],
  },
  {
    id: 'lindholm-salon-chair',
    brand: 'Mio',
    name: 'Lindholm Klädd Matsalsstol',
    series: 'Lindholm Stol',
    keywords: 'lindholm salon upholstered dining armchair velvet linen walnut oak',
    category: 'dining',
    w: 0.54,
    d: 0.56,
    h: 0.84,
    shape: 'rect',
    modelType: 'salon_chair',
    walkable: false,
    priceSek: 2495,
    finishes: [
      { name: 'Warm Oat Linen / Smoked Walnut', hex: '#5a3f2d', legHex: '#4f3524', seatHex: '#ded5c5' },
      { name: 'Sage Velvet / Smoked Walnut', hex: '#5a3f2d', legHex: '#4f3524', seatHex: '#4f6456' },
      { name: 'Terracotta Linen / Walnut', hex: '#5a3f2d', legHex: '#4f3524', seatHex: '#a35d46' },
      { name: 'Charcoal Wool / Black Ash', hex: '#2c2d30', legHex: '#232427', seatHex: '#52565c' },
    ],
  },
  {
    id: 'wilma-dining-6',
    name: 'Wilma Matgrupp 6 platser',
    series: 'Wilma 6-sit',
    category: 'dining',
    w: 2.00,
    d: 1.88,
    h: 1.00,
    shape: 'rect',
    modelType: 'dining_group_6',
    walkable: false,
    priceSek: 11990,
    finishes: [
      { name: 'Whitewashed Oak', hex: '#cfb593', seatHex: '#ddd7cb' },
      { name: 'Oiled Oak', hex: '#b68c5b', seatHex: '#59554f' },
      { name: 'Hand-Painted White', hex: '#f2f0ea', seatHex: '#d9d3c8' },
    ],
  },
  {
    id: 'linne-desk-140',
    name: 'Linné Skrivbord 140',
    series: 'Skrivbord',
    category: 'dining',
    w: 1.40,
    d: 0.65,
    h: 0.75,
    shape: 'rect',
    modelType: 'desk',
    walkable: false,
    priceSek: 4495,
    finishes: [
      { name: 'Natural Oak', hex: '#c49d6e', legHex: '#232528' },
      { name: 'Matte White / Oak', hex: '#f2f1ed', legHex: '#b89262' },
      { name: 'Smoked Walnut', hex: '#684c37', legHex: '#232528' },
    ],
  },
  {
    id: 'wilma-table-190',
    name: 'Wilma Matbord 190',
    series: 'Wilma',
    category: 'dining',
    w: 1.90,
    d: 1.05,
    h: 0.76,
    shape: 'rect',
    modelType: 'table_rect',
    walkable: false,
    priceSek: 6495,
    finishes: [
      { name: 'Whitewashed Oak', hex: '#cfb593' },
      { name: 'Oiled Oak', hex: '#b68c5b' },
      { name: 'Smoked Oak', hex: '#634d3a' },
      { name: 'Hand-Painted White', hex: '#f2f0ea' },
    ],
  },
  {
    id: 'wilma-table-145',
    name: 'Wilma Matbord 145',
    series: 'Wilma',
    category: 'dining',
    w: 1.45,
    d: 0.90,
    h: 0.76,
    shape: 'rect',
    modelType: 'table_rect',
    walkable: false,
    priceSek: 5295,
    finishes: [
      { name: 'Whitewashed Oak', hex: '#cfb593' },
      { name: 'Oiled Oak', hex: '#b68c5b' },
      { name: 'Hand-Painted White', hex: '#f2f0ea' },
    ],
  },
  {
    id: 'wilma-round-150',
    name: 'Wilma Runt Matbord Ø150',
    series: 'Wilma',
    category: 'dining',
    w: 1.50,
    d: 1.50,
    h: 0.76,
    shape: 'round',
    modelType: 'table_round',
    walkable: false,
    priceSek: 6295,
    finishes: [
      { name: 'Whitewashed Oak', hex: '#cfb593' },
      { name: 'Oiled Oak', hex: '#b68c5b' },
      { name: 'Hand-Painted White', hex: '#f2f0ea' },
    ],
  },
  {
    id: 'wilma-round-112',
    name: 'Wilma Runt Matbord Ø112',
    series: 'Wilma',
    category: 'dining',
    w: 1.12,
    d: 1.12,
    h: 0.76,
    shape: 'round',
    modelType: 'table_round',
    walkable: false,
    priceSek: 4995,
    finishes: [
      { name: 'Whitewashed Oak', hex: '#cfb593' },
      { name: 'Oiled Oak', hex: '#b68c5b' },
      { name: 'Hand-Painted White', hex: '#f2f0ea' },
    ],
  },
  {
    id: 'wilma-chair',
    name: 'Wilma Matstol',
    series: 'Wilma',
    category: 'dining',
    w: 0.46,
    d: 0.48,
    h: 1.00,
    shape: 'rect',
    modelType: 'chair',
    walkable: false,
    priceSek: 1195,
    finishes: [
      { name: 'Whitewashed Oak', hex: '#cfb593', seatHex: '#ddd7cb' },
      { name: 'Oiled Oak', hex: '#b68c5b', seatHex: '#59554f' },
      { name: 'Hand-Painted White', hex: '#f2f0ea', seatHex: '#d9d3c8' },
    ],
  },
  {
    id: 'bianca-coffee-sq',
    name: 'Bianca Soffbord 80×80',
    series: 'Bianca',
    category: 'dining',
    w: 0.80,
    d: 0.80,
    h: 0.45,
    shape: 'rect',
    modelType: 'coffee_rect',
    walkable: false,
    priceSek: 2495,
    finishes: [
      { name: 'White Marble / Black', hex: '#f1f0ec', legHex: '#232528' },
      { name: 'Green Marble / Brass', hex: '#46584d', legHex: '#b8964e' },
      { name: 'Smoked Oak', hex: '#634d3a', legHex: '#232528' },
    ],
  },
  {
    id: 'bianca-coffee-round',
    name: 'Bianca Runt Soffbord Ø80',
    series: 'Bianca',
    category: 'dining',
    w: 0.80,
    d: 0.80,
    h: 0.45,
    shape: 'round',
    modelType: 'coffee_round',
    walkable: false,
    priceSek: 2495,
    finishes: [
      { name: 'White Marble / Black', hex: '#f1f0ec', legHex: '#232528' },
      { name: 'Green Marble / Brass', hex: '#46584d', legHex: '#b8964e' },
      { name: 'Oiled Oak', hex: '#b68c5b', legHex: '#232528' },
    ],
  },

  // --- BEDS ---
  {
    id: 'newyork-bed-180',
    name: 'New York Kontinentalsäng 180',
    series: 'New York',
    category: 'bed',
    w: 1.80,
    d: 2.08,
    h: 1.28,
    shape: 'rect',
    modelType: 'bed',
    walkable: false,
    priceSek: 16995,
    finishes: [
      { name: 'Warm Sand', hex: '#cfc6b8', duvetHex: '#f5f4f0' },
      { name: 'Light Grey', hex: '#9ea2a6', duvetHex: '#edece8' },
      { name: 'Anthracite', hex: '#4c4f54', duvetHex: '#e6e4de' },
    ],
  },
  {
    id: 'sandhamn-bed-160',
    name: 'Sandhamn Kontinentalsäng 160',
    series: 'Sandhamn',
    category: 'bed',
    w: 1.60,
    d: 2.06,
    h: 1.15,
    shape: 'rect',
    modelType: 'bed',
    walkable: false,
    priceSek: 13995,
    finishes: [
      { name: 'Linen Beige', hex: '#d4cbbd', duvetHex: '#f6f5f2' },
      { name: 'Slate Grey', hex: '#7c8187', duvetHex: '#f2f1ed' },
      { name: 'Muted Sage', hex: '#8b9687', duvetHex: '#f4f3ef' },
    ],
  },
  {
    id: 'sense-bed-120',
    name: 'Sense Säng 120',
    series: 'Sense',
    category: 'bed',
    w: 1.20,
    d: 2.04,
    h: 1.10,
    shape: 'rect',
    modelType: 'bed',
    walkable: false,
    priceSek: 7995,
    finishes: [
      { name: 'Light Grey', hex: '#a9acae', duvetHex: '#f5f4f0' },
      { name: 'Sand Beige', hex: '#d2c8b8', duvetHex: '#f5f4f0' },
      { name: 'Dark Grey', hex: '#54575b', duvetHex: '#eae8e2' },
    ],
  },
  {
    id: 'sense-bed-90',
    name: 'Sense Enkelsäng 90',
    series: 'Sense',
    category: 'bed',
    w: 0.90,
    d: 2.04,
    h: 1.05,
    shape: 'rect',
    modelType: 'bed',
    walkable: false,
    priceSek: 5995,
    finishes: [
      { name: 'Light Grey', hex: '#a9acae', duvetHex: '#f5f4f0' },
      { name: 'Sand Beige', hex: '#d2c8b8', duvetHex: '#f5f4f0' },
    ],
  },

  // --- SIDEBOARDS & TV BENCHES ---
  {
    id: 'classic-coat-shelf',
    name: 'Klassisk Hatthylla & Skoställ',
    series: 'Nostalgi',
    keywords: 'classic coat hanger rack shoe rack shelf hallway klädhängare hatthylla skohylla skoställ',
    category: 'storage',
    w: 1.10,
    d: 0.32,
    h: 1.98,
    shape: 'rect',
    modelType: 'coat_shelf',
    wallMounted: true,
    mountY: 1.70,
    walkable: false,
    priceSek: 3295,
    finishes: [
      { name: 'Oiled Oak / Brass', hex: '#b68c5b', legHex: '#b8944f' },
      { name: 'Walnut / Matte Black', hex: '#63442e', legHex: '#25272b' },
      { name: 'Matte White / Chrome', hex: '#f1efe9', legHex: '#c8ced6' },
    ],
  },
  {
    id: 'wilma-sideboard',
    name: 'Wilma Skänk 145',
    series: 'Wilma',
    category: 'storage',
    w: 1.45,
    d: 0.44,
    h: 0.84,
    shape: 'rect',
    modelType: 'sideboard',
    walkable: false,
    priceSek: 5995,
    finishes: [
      { name: 'Whitewashed Oak', hex: '#cfb593' },
      { name: 'Oiled Oak', hex: '#b68c5b' },
      { name: 'Hand-Painted White', hex: '#f2f0ea' },
    ],
  },
  {
    id: 'tino-tv',
    name: 'Tino TV-bänk 180',
    series: 'Tino',
    category: 'storage',
    w: 1.80,
    d: 0.40,
    h: 0.55,
    shape: 'rect',
    modelType: 'tv_bench',
    walkable: false,
    priceSek: 3995,
    finishes: [
      { name: 'Matte White / Oak', hex: '#f2f1ed', legHex: '#b99364' },
      { name: 'Black Oak', hex: '#2c2d30', legHex: '#232426' },
      { name: 'Natural Oak', hex: '#bf9868', legHex: '#232426' },
    ],
  },
  {
    id: 'astrid-tv',
    name: 'Astrid TV-bänk 165',
    series: 'Astrid',
    category: 'storage',
    w: 1.65,
    d: 0.40,
    h: 0.60,
    shape: 'rect',
    modelType: 'tv_bench',
    walkable: false,
    priceSek: 4495,
    finishes: [
      { name: 'Natural Oak', hex: '#bf9868', legHex: '#242528' },
      { name: 'Walnut', hex: '#6f4e37', legHex: '#242528' },
      { name: 'Greige', hex: '#b9b2a6', legHex: '#242528' },
    ],
  },

  // --- RUGS (walkable & resizable!) ---
  {
    id: 'salong-heritage-rug',
    brand: 'Mio',
    name: 'Sekelskifte Mönstrad Ullmatta 280×400',
    series: 'Sekelskifte',
    keywords: 'sekelskifte persian vintage heritage bordered wool rug carpet 280 400 dining',
    category: 'rug',
    w: 2.80,
    d: 4.00,
    h: 0.015,
    shape: 'rect',
    modelType: 'rug_rect',
    walkable: true,
    resizable: true,
    priceSek: 8995,
    finishes: [
      { name: 'Antique Terracotta & Ivory', hex: '#a4644d' },
      { name: 'Faded Slate Blue & Cream', hex: '#5d6b76' },
      { name: 'Sage Olive & Sand', hex: '#7c8573' },
    ],
  },
  {
    id: 'braid-rug-250',
    name: 'Braid Ullmatta 250×350',
    series: 'Braid',
    category: 'rug',
    w: 2.50,
    d: 3.50,
    h: 0.014,
    shape: 'rect',
    modelType: 'rug_rect',
    walkable: true,
    resizable: true,
    priceSek: 5995,
    finishes: [
      { name: 'Cream Wool', hex: '#e6dfd1' },
      { name: 'Warm Grey', hex: '#a9a59c' },
      { name: 'Oatmeal', hex: '#d4cab9' },
    ],
  },
  {
    id: 'fermo-rug-160',
    name: 'Fermo Ullmatta 160×230',
    series: 'Fermo',
    category: 'rug',
    w: 1.60,
    d: 2.30,
    h: 0.016,
    shape: 'rect',
    modelType: 'rug_rect',
    walkable: true,
    resizable: true,
    priceSek: 3495,
    finishes: [
      { name: 'Off-White', hex: '#eae4d7' },
      { name: 'Stone Grey', hex: '#9f9d98' },
      { name: 'Warm Taupe', hex: '#b5a898' },
    ],
  },
  {
    id: 'olivia-rug-round',
    name: 'Olivia Rund Ullmatta Ø200',
    series: 'Olivia',
    category: 'rug',
    w: 2.00,
    d: 2.00,
    h: 0.012,
    shape: 'round',
    modelType: 'rug_round',
    walkable: true,
    resizable: true,
    priceSek: 2995,
    finishes: [
      { name: 'Cream Ivory', hex: '#e8e2d5' },
      { name: 'Soft Grey', hex: '#b6b4ae' },
    ],
  },

  // --- FLOOR POTS & WALL-HUNG 65" TV ---
  {
    id: 'pot-ficus',
    name: 'Stor Kruka + Fikus',
    series: 'Kruka',
    category: 'decor',
    w: 0.52,
    d: 0.52,
    h: 1.48,
    shape: 'round',
    modelType: 'potted_plant',
    walkable: false,
    priceSek: 1295,
    finishes: [
      { name: 'Warm Terracotta', hex: '#b86c4b', leafHex: '#3f6a40' },
      { name: 'Matte Black Ceramic', hex: '#2d3033', leafHex: '#3f6a40' },
      { name: 'Sand Stoneware', hex: '#cfc5b4', leafHex: '#467346' },
      { name: 'Cream Ceramic', hex: '#ebe7de', leafHex: '#467346' },
    ],
  },
  {
    id: 'pot-olive',
    name: 'Stor Kruka + Olivträd',
    series: 'Olivträd',
    category: 'decor',
    w: 0.60,
    d: 0.60,
    h: 1.65,
    shape: 'round',
    modelType: 'potted_olive',
    walkable: false,
    priceSek: 1695,
    finishes: [
      { name: 'Aged Terracotta', hex: '#b57252', leafHex: '#6c8266' },
      { name: 'Anthracite Concrete', hex: '#4a4e52', leafHex: '#6c8266' },
      { name: 'Limestone Beige', hex: '#d4ccbd', leafHex: '#73896d' },
    ],
  },
  {
    id: 'tv-65-wall',
    name: '65" Platt-TV (Vägghängd)',
    series: '65" TV',
    category: 'decor',
    w: 1.45,
    d: 0.12,
    h: 0.84,
    shape: 'rect',
    modelType: 'wall_tv',
    walkable: true, // hangs at 1.05m so TV benches can sit underneath cleanly
    wallMounted: true,
    mountY: 1.05,
    priceSek: 11990,
    finishes: [
      { name: 'Matte Black Bezel', hex: '#181a1d' },
      { name: 'Brushed Silver Bezel', hex: '#7c8288' },
    ],
  },

  // =========================================================================
  // IKEA CATALOGUE ADDITIONS (Curated for Scandinavian 4-Room Apartment)
  // =========================================================================

  // --- IKEA SOFAS & ARMCHAIRS ---
  {
    id: 'kivik-3-ikea',
    brand: 'IKEA',
    name: 'IKEA KIVIK 3-sits Soffa',
    series: 'KIVIK',
    category: 'sofa',
    w: 2.28,
    d: 0.95,
    h: 0.83,
    shape: 'rect',
    modelType: 'sofa',
    walkable: false,
    priceSek: 4995,
    finishes: [
      { name: 'Tibbleby Beige/Grey', hex: '#c8c0b4', legHex: '#232426' },
      { name: 'Tresund Anthracite', hex: '#44464a', legHex: '#1d1e20' },
      { name: 'Orrsta Light Grey', hex: '#a4a7aa', legHex: '#232426' },
      { name: 'Kelinge Beige', hex: '#d7cdb8', legHex: '#232426' },
    ],
  },
  {
    id: 'soderhamn-divan-ikea',
    brand: 'IKEA',
    name: 'IKEA SÖDERHAMN 3-sits Schäslong',
    series: 'SÖDERHAMN',
    category: 'sofa',
    w: 2.79,
    d: 1.51,
    h: 0.83,
    shape: 'divan_l',
    modelType: 'divan_right',
    walkable: false,
    priceSek: 8495,
    finishes: [
      { name: 'Viarp Beige/Brown', hex: '#c7beb0', legHex: '#8d8f93' },
      { name: 'Fridtuna Dark Grey', hex: '#4c4f53', legHex: '#232528' },
      { name: 'Tonerud Grey', hex: '#96999d', legHex: '#8d8f93' },
      { name: 'Gransel Natural', hex: '#d8d0c1', legHex: '#8d8f93' },
    ],
  },
  {
    id: 'stockholm-sofa-ikea',
    brand: 'IKEA',
    name: 'IKEA STOCKHOLM 3-sits Soffa',
    series: 'STOCKHOLM',
    category: 'sofa',
    w: 2.11,
    d: 0.88,
    h: 0.80,
    shape: 'rect',
    modelType: 'sofa',
    walkable: false,
    priceSek: 16995,
    finishes: [
      { name: 'Seglora Natural Leather', hex: '#8f5232', legHex: '#5c3f2b' },
      { name: 'Sandbacka Dark Green', hex: '#384e42', legHex: '#5c3f2b' },
      { name: 'Mostorp Beige', hex: '#d1c6b4', legHex: '#5c3f2b' },
    ],
  },
  {
    id: 'strandmon-ikea',
    brand: 'IKEA',
    name: 'IKEA STRANDMON Öronlappsfåtölj',
    series: 'STRANDMON',
    category: 'sofa',
    w: 0.82,
    d: 0.96,
    h: 1.01,
    shape: 'rect',
    modelType: 'armchair',
    walkable: false,
    priceSek: 3295,
    finishes: [
      { name: 'Nordvalla Dark Grey', hex: '#505358', legHex: '#3e2d20' },
      { name: 'Skiftebo Yellow', hex: '#d4a338', legHex: '#3e2d20' },
      { name: 'Djuparp Dark Green', hex: '#345041', legHex: '#3e2d20' },
      { name: 'Tallmyra Rust', hex: '#9e533e', legHex: '#3e2d20' },
    ],
  },
  {
    id: 'poang-ikea',
    brand: 'IKEA',
    name: 'IKEA POÄNG Fåtölj',
    series: 'POÄNG',
    category: 'sofa',
    w: 0.68,
    d: 0.82,
    h: 1.00,
    shape: 'rect',
    modelType: 'armchair',
    walkable: false,
    priceSek: 1795,
    finishes: [
      { name: 'Birch / Knisa Light Beige', hex: '#dad2c3', legHex: '#cfb388' },
      { name: 'Oak / Hillared Anthracite', hex: '#4b4e53', legHex: '#b48a5a' },
      { name: 'Brown / Glose Black Leather', hex: '#28292c', legHex: '#4f3827' },
    ],
  },

  // --- IKEA TABLES, DINING & DESKS ---
  {
    id: 'strandtorp-bergmund-8',
    brand: 'IKEA',
    name: 'IKEA STRANDTORP / BERGMUND Matgrupp 8 platser',
    series: 'STRANDTORP / BERGMUND',
    keywords: 'strandford strandtorp bergmund 8 dining table chairs',
    category: 'dining',
    w: 3.46,
    d: 1.82,
    h: 0.96,
    shape: 'rect',
    modelType: 'dining_group_8',
    walkable: false,
    priceSek: 14955,
    finishes: [
      { name: 'White / Gunnared Grey', hex: '#f2efe8', legHex: '#ece9e2', seatHex: '#7e8286' },
      { name: 'Brown / Gunnared Grey', hex: '#6b4c35', legHex: '#5a3f2b', seatHex: '#5e6166' },
      { name: 'Black / Gunnared Dark Grey', hex: '#2d2e30', legHex: '#252629', seatHex: '#4b4e53' },
    ],
  },
  {
    id: 'strandtorp-260-ikea',
    brand: 'IKEA',
    name: 'IKEA STRANDTORP Utdragbart Matbord 150–260',
    series: 'STRANDTORP',
    keywords: 'strandford strandtorp extendable dining table 8',
    category: 'dining',
    w: 2.60,
    d: 0.95,
    h: 0.75,
    shape: 'rect',
    modelType: 'table_rect',
    walkable: false,
    priceSek: 6995,
    finishes: [
      { name: 'White', hex: '#f2efe8', legHex: '#ece9e2' },
      { name: 'Brown Stained', hex: '#6b4c35', legHex: '#5a3f2b' },
      { name: 'Black', hex: '#2d2e30', legHex: '#252629' },
    ],
  },
  {
    id: 'bergmund-chair-ikea',
    brand: 'IKEA',
    name: 'IKEA BERGMUND Stol',
    series: 'BERGMUND',
    keywords: 'bergmund strandford strandtorp dining chair',
    category: 'dining',
    w: 0.52,
    d: 0.56,
    h: 0.96,
    shape: 'rect',
    modelType: 'bergmund_chair',
    walkable: false,
    priceSek: 995,
    finishes: [
      { name: 'White / Gunnared Grey', hex: '#ece9e2', legHex: '#ece9e2', seatHex: '#7e8286' },
      { name: 'Brown / Gunnared Grey', hex: '#5a3f2b', legHex: '#5a3f2b', seatHex: '#5e6166' },
      { name: 'Black / Gunnared Dark Grey', hex: '#252629', legHex: '#252629', seatHex: '#4b4e53' },
    ],
  },
  {
    id: 'morbylanga-220-ikea',
    brand: 'IKEA',
    name: 'IKEA MÖRBYLÅNGA Matbord 220',
    series: 'MÖRBYLÅNGA',
    category: 'dining',
    w: 2.20,
    d: 1.00,
    h: 0.74,
    shape: 'rect',
    modelType: 'table_rect',
    walkable: false,
    priceSek: 9995,
    finishes: [
      { name: 'Oak Veneer', hex: '#b58b58', legHex: '#8d683f' },
      { name: 'Dark Brown Oak', hex: '#5b4331', legHex: '#463325' },
    ],
  },
  {
    id: 'docksta-round-ikea',
    brand: 'IKEA',
    name: 'IKEA DOCKSTA Runt Matbord Ø103',
    series: 'DOCKSTA',
    category: 'dining',
    w: 1.03,
    d: 1.03,
    h: 0.75,
    shape: 'round',
    modelType: 'table_round',
    walkable: false,
    priceSek: 2495,
    finishes: [
      { name: 'White / White Pedestal', hex: '#f4f3ef', legHex: '#eceae4' },
    ],
  },
  {
    id: 'ekedalen-chair-ikea',
    brand: 'IKEA',
    name: 'IKEA EKEDALEN Stol (Discontinued)',
    series: 'EKEDALEN',
    keywords: 'ekedalen ikea dining chair discontinued utgangen white oak',
    category: 'dining',
    w: 0.45,
    d: 0.51,
    h: 0.95,
    shape: 'rect',
    modelType: 'ekedalen_chair',
    walkable: false,
    priceSek: 795,
    finishes: [
      { name: 'White / Orrsta Light Grey', hex: '#f2f0ea', legHex: '#eceae4', seatHex: '#b8b9bb' },
      { name: 'Oak / Orrsta Light Grey', hex: '#bf9866', legHex: '#b58e5c', seatHex: '#b8b9bb' },
      { name: 'Dark Brown / Orrsta Light Grey', hex: '#4f3828', legHex: '#443022', seatHex: '#b8b9bb' },
      { name: 'White / Hakebo Beige', hex: '#f2f0ea', legHex: '#eceae4', seatHex: '#d4cab8' },
    ],
  },
  {
    id: 'odger-chair-ikea',
    brand: 'IKEA',
    name: 'IKEA ODGER Matstol',
    series: 'ODGER',
    category: 'dining',
    w: 0.45,
    d: 0.51,
    h: 0.81,
    shape: 'rect',
    modelType: 'chair',
    walkable: false,
    priceSek: 995,
    finishes: [
      { name: 'White / Beige', hex: '#ebe7de', seatHex: '#ebe7de' },
      { name: 'Anthracite', hex: '#3e4146', seatHex: '#3e4146' },
      { name: 'Blue', hex: '#4c657d', seatHex: '#4c657d' },
    ],
  },
  {
    id: 'alex-desk-ikea',
    brand: 'IKEA',
    name: 'IKEA ALEX / LAGKAPTEN Skrivbord 140',
    series: 'ALEX',
    category: 'dining',
    w: 1.40,
    d: 0.60,
    h: 0.73,
    shape: 'rect',
    modelType: 'alex_desk',
    walkable: false,
    priceSek: 1995,
    finishes: [
      { name: 'Matte White', hex: '#f2f1ed', drawerHex: '#ecebe6', legHex: '#f2f1ed' },
      { name: 'White / White Stained Oak', hex: '#cfb593', drawerHex: '#f2f1ed', legHex: '#f2f1ed' },
      { name: 'Black-Brown / Turquoise', hex: '#38302b', drawerHex: '#3e5d66', legHex: '#252629' },
    ],
  },
  {
    id: 'stockholm-coffee-ikea',
    brand: 'IKEA',
    name: 'IKEA STOCKHOLM Soffbord 180×59',
    series: 'STOCKHOLM',
    category: 'dining',
    w: 1.80,
    d: 0.59,
    h: 0.40,
    shape: 'rect',
    modelType: 'coffee_rect',
    walkable: false,
    priceSek: 2995,
    finishes: [
      { name: 'Walnut Veneer', hex: '#714e36', legHex: '#593c28' },
    ],
  },
  {
    id: 'listerby-coffee-ikea',
    brand: 'IKEA',
    name: 'IKEA LISTERBY Runt Soffbord Ø90',
    series: 'LISTERBY',
    category: 'dining',
    w: 0.90,
    d: 0.90,
    h: 0.45,
    shape: 'round',
    modelType: 'coffee_round',
    walkable: false,
    priceSek: 1995,
    finishes: [
      { name: 'Oak Veneer', hex: '#ba9160', legHex: '#a37b4b' },
      { name: 'White Stained Oak', hex: '#d3bb99', legHex: '#c3aa88' },
      { name: 'Dark Brown Beech', hex: '#4f3a2c', legHex: '#433024' },
    ],
  },

  // --- IKEA BEDS ---
  {
    id: 'malm-bed-180-ikea',
    brand: 'IKEA',
    name: 'IKEA MALM Sängstomme 180',
    series: 'MALM',
    category: 'bed',
    w: 1.96,
    d: 2.09,
    h: 1.00,
    shape: 'rect',
    modelType: 'bed',
    walkable: false,
    priceSek: 4495,
    finishes: [
      { name: 'White', hex: '#f2f1ec', duvetHex: '#f8f7f3' },
      { name: 'Oak Veneer', hex: '#bf9665', duvetHex: '#f5f3ee' },
      { name: 'Black-Brown', hex: '#332b26', duvetHex: '#e9e7e0' },
    ],
  },
  {
    id: 'hemnes-bed-90-ikea',
    brand: 'IKEA',
    name: 'IKEA HEMNES Dagbädd 90',
    series: 'HEMNES',
    category: 'bed',
    w: 0.89,
    d: 2.09,
    h: 0.83,
    shape: 'rect',
    modelType: 'bed',
    walkable: false,
    priceSek: 3495,
    finishes: [
      { name: 'White Stain', hex: '#f2f0ea', duvetHex: '#e6ecee' },
      { name: 'Dark Grey', hex: '#54575c', duvetHex: '#edece6' },
    ],
  },

  // --- IKEA BOOKSHELVES, DRESSERS & TV STORAGE ---
  {
    id: 'billy-160-ikea',
    brand: 'IKEA',
    name: 'IKEA BILLY Bokhylla 160',
    series: 'BILLY',
    category: 'storage',
    w: 1.60,
    d: 0.28,
    h: 2.02,
    shape: 'rect',
    modelType: 'bookshelf',
    walkable: false,
    priceSek: 1590,
    finishes: [
      { name: 'White', hex: '#f2f1ed' },
      { name: 'Birch Veneer', hex: '#d8be98' },
      { name: 'Oak Veneer', hex: '#ba9263' },
      { name: 'Black-Brown', hex: '#342c27' },
    ],
  },
  {
    id: 'kallax-4x4-ikea',
    brand: 'IKEA',
    name: 'IKEA KALLAX Hylla 4×4 (147×147)',
    series: 'KALLAX',
    category: 'storage',
    w: 1.47,
    d: 0.39,
    h: 1.47,
    shape: 'rect',
    modelType: 'cube_shelf',
    walkable: false,
    priceSek: 1499,
    finishes: [
      { name: 'White', hex: '#f3f2ee' },
      { name: 'White Stained Oak', hex: '#cfb593' },
      { name: 'Black-Brown', hex: '#342d28' },
    ],
  },
  {
    id: 'besta-tv-ikea',
    brand: 'IKEA',
    name: 'IKEA BESTÅ TV-bänk 180',
    series: 'BESTÅ',
    category: 'storage',
    w: 1.80,
    d: 0.42,
    h: 0.48,
    shape: 'rect',
    modelType: 'tv_bench',
    walkable: false,
    priceSek: 3295,
    finishes: [
      { name: 'White / Oak Top', hex: '#f1f0ec', legHex: '#b89262' },
      { name: 'Dark Grey / Black', hex: '#4a4d52', legHex: '#232427' },
      { name: 'Walnut Effect', hex: '#6c4d38', legHex: '#232427' },
    ],
  },
  {
    id: 'malm-dresser-ikea',
    brand: 'IKEA',
    name: 'IKEA MALM Byrå 6 Lådor 160',
    series: 'MALM',
    category: 'storage',
    w: 1.60,
    d: 0.48,
    h: 0.78,
    shape: 'rect',
    modelType: 'dresser',
    walkable: false,
    priceSek: 2495,
    finishes: [
      { name: 'White', hex: '#f2f1ed' },
      { name: 'Oak Veneer', hex: '#bc9362' },
      { name: 'Black-Brown', hex: '#342b26' },
    ],
  },
  {
    id: 'hemnes-nightstand-ikea',
    brand: 'IKEA',
    name: 'IKEA HEMNES Nattduksbord',
    series: 'HEMNES',
    category: 'storage',
    w: 0.46,
    d: 0.35,
    h: 0.70,
    shape: 'rect',
    modelType: 'dresser',
    walkable: false,
    priceSek: 795,
    finishes: [
      { name: 'White Stain', hex: '#f2f0ea' },
      { name: 'Black-Brown', hex: '#362e29' },
      { name: 'Light Brown', hex: '#b3885c' },
    ],
  },

  // --- IKEA RUGS (walkable & resizable) ---
  {
    id: 'stockholm-rug-ikea',
    brand: 'IKEA',
    name: 'IKEA STOCKHOLM Ullmatta 250×350',
    series: 'STOCKHOLM',
    category: 'rug',
    w: 2.50,
    d: 3.50,
    h: 0.015,
    shape: 'rect',
    modelType: 'rug_rect',
    walkable: true,
    resizable: true,
    priceSek: 4995,
    finishes: [
      { name: 'Off-White / Charcoal Flatweave', hex: '#ded7c9' },
      { name: 'Warm Sand Wool', hex: '#cbbba4' },
    ],
  },
  {
    id: 'lohals-rug-ikea',
    brand: 'IKEA',
    name: 'IKEA LOHALS Jutematta 200×300',
    series: 'LOHALS',
    category: 'rug',
    w: 2.00,
    d: 3.00,
    h: 0.014,
    shape: 'rect',
    modelType: 'rug_rect',
    walkable: true,
    resizable: true,
    priceSek: 1795,
    finishes: [
      { name: 'Natural Jute', hex: '#c7ae82' },
    ],
  },

  // --- IKEA PLANTS & FLOOR LAMPS ---
  {
    id: 'fejka-monstera-ikea',
    brand: 'IKEA',
    name: 'IKEA FEJKA Monstera i Kruka',
    series: 'FEJKA',
    category: 'decor',
    w: 0.55,
    d: 0.55,
    h: 1.35,
    shape: 'round',
    modelType: 'potted_plant',
    walkable: false,
    priceSek: 699,
    finishes: [
      { name: 'Glazed White Pot', hex: '#eeece6', leafHex: '#35663b' },
      { name: 'Terracotta Pot', hex: '#b86c4b', leafHex: '#35663b' },
      { name: 'Matte Black Pot', hex: '#2d3033', leafHex: '#35663b' },
    ],
  },
  // =========================================================================
  // LAMPS & LIGHTING (IKEA & Mio — Ceiling, Floor, Table & Wall Sconces)
  // =========================================================================
  {
    id: 'hektar-lamp-ikea',
    brand: 'IKEA',
    name: 'IKEA HEKTAR Golvlampa',
    series: 'HEKTAR',
    category: 'lighting',
    w: 0.38,
    d: 0.38,
    h: 1.81,
    shape: 'round',
    modelType: 'floor_lamp',
    walkable: false,
    isLamp: true,
    priceSek: 699,
    finishes: [
      { name: 'Dark Grey Matte', hex: '#383b40', innerHex: '#ffe3b3' },
      { name: 'Beige Matte', hex: '#d3cbbd', innerHex: '#ffe8bf' },
    ],
  },
  {
    id: 'ikea-skaftet-arc',
    brand: 'IKEA',
    name: 'IKEA SKAFTET Båggolvlampa',
    series: 'SKAFTET',
    category: 'lighting',
    w: 0.48,
    d: 1.05,
    h: 2.08,
    shape: 'rect',
    modelType: 'arc_lamp',
    walkable: false,
    isLamp: true,
    priceSek: 1195,
    finishes: [
      { name: 'Brass / Off-White Linen', hex: '#b89452', shadeHex: '#f4eee1', innerHex: '#ffdfa8' },
      { name: 'Matte Black / Grey Linen', hex: '#282a2e', shadeHex: '#cbc7be', innerHex: '#ffe4b8' },
    ],
  },
  {
    id: 'ikea-simrishamn-floor',
    brand: 'IKEA',
    name: 'IKEA SIMRISHAMN Golvlampa Opal',
    series: 'SIMRISHAMN',
    category: 'lighting',
    w: 0.30,
    d: 0.30,
    h: 1.58,
    shape: 'round',
    modelType: 'globe_floor_lamp',
    walkable: false,
    isLamp: true,
    priceSek: 995,
    finishes: [
      { name: 'Chrome / Opal White', hex: '#cfd4da', innerHex: '#fff0d4' },
      { name: 'Brushed Brass / Opal White', hex: '#c5a25b', innerHex: '#ffe6ba' },
    ],
  },
  {
    id: 'mio-grace-floor',
    brand: 'Mio',
    name: 'Mio Grace Golvlampa',
    series: 'Grace',
    category: 'lighting',
    w: 0.44,
    d: 0.44,
    h: 1.56,
    shape: 'round',
    modelType: 'shade_floor_lamp',
    walkable: false,
    isLamp: true,
    priceSek: 1795,
    finishes: [
      { name: 'Warm Sand / Brass', hex: '#d7cdbc', legHex: '#b89452', innerHex: '#ffe1ae' },
      { name: 'Velvet Forest / Brass', hex: '#3d5547', legHex: '#b89452', innerHex: '#ffdca4' },
      { name: 'Charcoal Linen / Black', hex: '#43464b', legHex: '#242629', innerHex: '#ffe4b8' },
    ],
  },
  {
    id: 'mio-chloe-pendant',
    brand: 'Mio',
    name: 'Mio Chloe Taklampa 3-ljus',
    series: 'Chloe',
    category: 'lighting',
    w: 0.56,
    d: 0.56,
    h: 1.12,
    shape: 'round',
    modelType: 'ceiling_chandelier',
    walkable: true,
    ceilingMounted: true,
    isLamp: true,
    priceSek: 2495,
    finishes: [
      { name: 'Brushed Brass / Opal', hex: '#c6a256', innerHex: '#ffe5b8' },
      { name: 'Matte Black / Smoke Opal', hex: '#282a2e', innerHex: '#ffdfaa' },
    ],
  },
  {
    id: 'mio-atelier-pendant',
    brand: 'Mio',
    name: 'Mio Atelier Taklampa Ø60',
    series: 'Atelier',
    category: 'lighting',
    w: 0.60,
    d: 0.60,
    h: 0.96,
    shape: 'round',
    modelType: 'ceiling_drum',
    walkable: true,
    ceilingMounted: true,
    isLamp: true,
    priceSek: 1995,
    finishes: [
      { name: 'Natural Linen', hex: '#e7dfd0', legHex: '#b89452', innerHex: '#ffe4b5' },
      { name: 'Warm Greige Linen', hex: '#cfc5b4', legHex: '#2b2c30', innerHex: '#ffe2b0' },
    ],
  },
  {
    id: 'ikea-simrishamn-pendant',
    brand: 'IKEA',
    name: 'IKEA SIMRISHAMN Taklampa 7-arm',
    series: 'SIMRISHAMN',
    category: 'lighting',
    w: 0.68,
    d: 0.68,
    h: 1.05,
    shape: 'round',
    modelType: 'ceiling_chandelier',
    walkable: true,
    ceilingMounted: true,
    isLamp: true,
    priceSek: 1295,
    finishes: [
      { name: 'Chrome / Opal Glass', hex: '#d4d8dd', innerHex: '#ffebd0' },
      { name: 'Brass / Opal Glass', hex: '#c49e54', innerHex: '#ffe2b4' },
    ],
  },
  {
    id: 'ikea-vindkast-pendant',
    brand: 'IKEA',
    name: 'IKEA VINDKAST Taklampa Ø50',
    series: 'VINDKAST',
    category: 'lighting',
    w: 0.50,
    d: 0.50,
    h: 1.02,
    shape: 'round',
    modelType: 'ceiling_drum',
    walkable: true,
    ceilingMounted: true,
    isLamp: true,
    priceSek: 399,
    finishes: [
      { name: 'Soft Cloud White', hex: '#f4f2ee', legHex: '#d8d5cf', innerHex: '#ffe9c6' },
    ],
  },
  {
    id: 'ikea-skurup-pendant',
    brand: 'IKEA',
    name: 'IKEA SKURUP Taklampa 38',
    series: 'SKURUP',
    category: 'lighting',
    w: 0.38,
    d: 0.38,
    h: 1.18,
    shape: 'round',
    modelType: 'ceiling_dome',
    walkable: true,
    ceilingMounted: true,
    isLamp: true,
    priceSek: 349,
    finishes: [
      { name: 'Matte Black / Brass Inside', hex: '#26282b', legHex: '#b89452', innerHex: '#ffdfa4' },
      { name: 'Off-White Matte', hex: '#efede8', legHex: '#b89452', innerHex: '#ffe8c0' },
    ],
  },
  {
    id: 'ikea-fado-table',
    brand: 'IKEA',
    name: 'IKEA FADO Bordslampa Ø25',
    series: 'FADO',
    category: 'lighting',
    w: 0.25,
    d: 0.25,
    h: 0.26,
    shape: 'round',
    modelType: 'orb_lamp',
    walkable: true,
    surfaceMounted: true,
    isLamp: true,
    priceSek: 199,
    finishes: [
      { name: 'Opal White Glass', hex: '#f5f2eb', innerHex: '#ffe3b3' },
      { name: 'Warm Grey Tinted Glass', hex: '#9e9b95', innerHex: '#ffdca0' },
    ],
  },
  {
    id: 'ikea-tarnaby-lamp',
    brand: 'IKEA',
    name: 'IKEA TÄRNABY Bordslampa',
    series: 'TÄRNABY',
    category: 'lighting',
    w: 0.16,
    d: 0.16,
    h: 0.25,
    shape: 'round',
    modelType: 'lantern_lamp',
    walkable: true,
    surfaceMounted: true,
    isLamp: true,
    priceSek: 299,
    finishes: [
      { name: 'Anthracite / Clear Glass', hex: '#383b40', innerHex: '#ffbe6b' },
      { name: 'Beige / Clear Glass', hex: '#d3cbbd', innerHex: '#ffc475' },
    ],
  },
  {
    id: 'mio-vega-table',
    brand: 'Mio',
    name: 'Mio Vega Bordslampa',
    series: 'Vega',
    category: 'lighting',
    w: 0.34,
    d: 0.34,
    h: 0.52,
    shape: 'round',
    modelType: 'table_lamp',
    walkable: true,
    surfaceMounted: true,
    isLamp: true,
    priceSek: 895,
    finishes: [
      { name: 'Sand Ceramic / Linen', hex: '#cbbba4', shadeHex: '#f1ebe0', innerHex: '#ffe3b5' },
      { name: 'Dark Stone / Charcoal', hex: '#43464b', shadeHex: '#d9d3c8', innerHex: '#ffe0aa' },
    ],
  },
  {
    id: 'mio-wall-sconce',
    brand: 'Mio',
    name: 'Mio Wall Street Vägglampa',
    series: 'Wall Street',
    category: 'lighting',
    w: 0.22,
    d: 0.28,
    h: 0.36,
    shape: 'rect',
    modelType: 'wall_sconce',
    walkable: true,
    wallMounted: true,
    mountY: 1.68,
    isLamp: true,
    priceSek: 795,
    finishes: [
      { name: 'Matte Black / Brass', hex: '#26282b', legHex: '#b89452', innerHex: '#ffe0a8' },
      { name: 'Brushed Brass', hex: '#c5a25b', legHex: '#c5a25b', innerHex: '#ffe5b8' },
    ],
  },
];

export function getCatalogItem(id) {
  return MIO_CATALOG.find((item) => item.id === id) || null;
}

/**
 * Returns interactive sitting spots ({ key, label, seatPos, approachPos, approachCandidates,
 * forwardYaw, actorYaw, eyeY, seatY, kind })
 * for all placed sofas, armchairs, chairs, and dining groups.
 */
export function collectFurnitureSeats(items = []) {
  const seats = [];
  for (const item of items) {
    const spec = getCatalogItem(item.catalogId);
    if (!spec) continue;
    const rad = (item.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const toWorld = (lx, lz) => ({
      x: item.x + lx * cos - lz * sin,
      z: item.z + lx * sin + lz * cos,
    });
    const frontX = -sin;
    const frontZ = cos;
    const forwardYaw = Math.atan2(-frontX, -frontZ);
    const actorYaw = Math.atan2(frontX, frontZ);

    const mt = spec.modelType;
    if (mt === 'sofa' || mt === 'divan' || mt === 'divan_right') {
      const isDivan = mt === 'divan' || mt === 'divan_right';
      const w = item.customW || spec.w;
      const d = item.customD || spec.d;
      const mainD = isDivan ? 0.92 : d;
      const backZ = isDivan ? -d / 2 : -mainD / 2;
      const seatZ = backZ + 0.56;
      const appZ = backZ + mainD + 0.34; // strictly outside main sofa OBB (>= 0.34m)
      const armW = 0.16;
      const seatW = (w - armW * 2 - 0.04) / 3;
      const offsets = w > 1.8 ? [-seatW, 0, seatW] : [0];
      const onNegX = mt === 'divan_right';
      const divanW = 0.96;
      offsets.forEach((lx, idx) => {
        // Keep divan chaise-side approach on clear floor beside the chaise extension (>= 0.36m clear)
        let appX = lx;
        if (isDivan && onNegX && lx < -w / 2 + divanW + 0.08) {
          appX = -w / 2 + divanW + 0.36;
        } else if (isDivan && !onNegX && lx > w / 2 - divanW - 0.08) {
          appX = w / 2 - divanW - 0.36;
        }
        seats.push({
          key: `${item.uid}-s${idx}`,
          label: spec.name,
          seatPos: toWorld(lx, seatZ),
          approachPos: toWorld(appX, appZ),
          forwardYaw,
          actorYaw,
          eyeY: 1.12,
          seatY: 0.44,
          kind: 'sofa',
        });
      });
    } else if (mt === 'armchair') {
      const d = item.customD || spec.d;
      seats.push({
        key: `${item.uid}-ac`,
        label: spec.name,
        seatPos: toWorld(0, 0.08),
        approachPos: toWorld(0, d / 2 + 0.46),
        forwardYaw,
        actorYaw,
        eyeY: 1.12,
        seatY: 0.43,
        kind: 'armchair',
      });
    } else if (mt === 'armchair_ottoman') {
      const w = item.customW || spec.w;
      const d = item.customD || spec.d;
      const cz = -d / 2 + 0.40;
      const sideX = w / 2 + 0.34;
      const appL = toWorld(-sideX, cz + 0.25);
      const appR = toWorld(sideX, cz + 0.25);
      seats.push({
        key: `${item.uid}-ao`,
        label: spec.name,
        seatPos: toWorld(0, cz + 0.04),
        approachPos: appL,
        approachCandidates: [appL, appR],
        forwardYaw,
        actorYaw,
        eyeY: 1.10,
        seatY: 0.43,
        kind: 'armchair',
      });
    } else if (mt === 'chair' || mt === 'bergmund_chair' || mt === 'ekedalen_chair' || mt === 'salon_chair') {
      const w = item.customW || spec.w;
      const d = item.customD || spec.d;
      const sx = w / 2 + 0.34;
      const sz = d / 2 + 0.34;
      const appR = toWorld(sx, 0.04);
      const appL = toWorld(-sx, 0.04);
      const appF = toWorld(0, sz);
      const appB = toWorld(0, -sz);
      seats.push({
        key: `${item.uid}-ch`,
        label: spec.name,
        seatPos: toWorld(0, 0.04),
        approachPos: appR,
        approachCandidates: [appR, appL, appF, appB],
        forwardYaw,
        actorYaw,
        eyeY: mt === 'ekedalen_chair' ? 1.18 : 1.16,
        seatY: mt === 'ekedalen_chair' ? 0.48 : 0.46,
        kind: 'dining_chair',
      });
    } else if (mt === 'dining_group_6') {
      const td = 1.05;
      for (const cx of [-0.58, 0, 0.58]) {
        for (const side of [-1, 1]) {
          const cz = side * (td / 2 + 0.20);
          const fx = frontX * -side;
          const fz = frontZ * -side;
          seats.push({
            key: `${item.uid}-dg-${cx}-${side}`,
            label: spec.name,
            seatPos: toWorld(cx, cz),
            approachPos: toWorld(cx, side * (td / 2 + 0.76)),
            forwardYaw: Math.atan2(-fx, -fz),
            actorYaw: Math.atan2(fx, fz),
            eyeY: 1.16,
            seatY: 0.46,
            kind: 'dining_chair',
          });
        }
      }
    } else if (mt === 'dining_group_8') {
      const tw = 2.60;
      const td = 0.95;
      for (const cx of [-0.68, 0, 0.68]) {
        for (const side of [-1, 1]) {
          const cz = side * (td / 2 + 0.20);
          const fx = frontX * -side;
          const fz = frontZ * -side;
          seats.push({
            key: `${item.uid}-dg8-${cx}-${side}`,
            label: spec.name,
            seatPos: toWorld(cx, cz),
            approachPos: toWorld(cx, side * (td / 2 + 0.78)),
            forwardYaw: Math.atan2(-fx, -fz),
            actorYaw: Math.atan2(fx, fz),
            eyeY: 1.16,
            seatY: 0.46,
            kind: 'dining_chair',
          });
        }
      }
      for (const endSide of [-1, 1]) {
        const cx = endSide * (tw / 2 + 0.20);
        const fx = -endSide * cos;
        const fz = -endSide * sin;
        seats.push({
          key: `${item.uid}-dg8-end-${endSide}`,
          label: spec.name,
          seatPos: toWorld(cx, 0),
          approachPos: toWorld(endSide * (tw / 2 + 0.78), 0),
          forwardYaw: Math.atan2(-fx, -fz),
          actorYaw: Math.atan2(fx, fz),
          eyeY: 1.16,
          seatY: 0.46,
          kind: 'dining_chair',
        });
      }
    }
  }
  for (const s of seats) {
    const floorY = getFloorElevation(s.seatPos.x, s.seatPos.z);
    if (floorY !== 0) {
      s.eyeY += floorY;
      s.seatY += floorY;
    }
  }
  return seats;
}

export function formatPriceSek(amount) {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} kr`;
}

/**
 * Returns the catalog price or an area-based estimate when a resizable carpet
 * has been customized away from its standard catalog dimensions.
 */
export function estimateItemPrice(spec, item = null) {
  if (!spec) return { price: 0, basePrice: 0, isEstimated: false, areaSqm: 0, note: '' };
  const basePrice = spec.priceSek || 0;
  const w = item?.customW || spec.w;
  const d = item?.customD || spec.d;

  const isCustomCarpet =
    spec.category === 'rug' &&
    Boolean(spec.resizable) &&
    (Math.abs(w - spec.w) > 0.02 || Math.abs(d - spec.d) > 0.02);

  const area = (width, depth) =>
    spec.shape === 'round' ? Math.PI * (width / 2) ** 2 : width * depth;

  const customArea = area(w, d);
  if (!isCustomCarpet) {
    return {
      price: basePrice,
      basePrice,
      isEstimated: false,
      areaSqm: customArea,
      baseAreaSqm: customArea,
      note: '',
    };
  }

  const baseArea = area(spec.w, spec.d);
  // Proportional area scaling + 10% custom-order/tailoring factor, rounded to nearest 50 kr
  const rawPrice = basePrice * (customArea / Math.max(0.05, baseArea)) * 1.1;
  const estPrice = Math.max(495, Math.round(rawPrice / 50) * 50);

  const sizeStr =
    spec.shape === 'round'
      ? `Ø${Math.round(w * 100)} cm`
      : `${Math.round(w * 100)}×${Math.round(d * 100)} cm`;
  const baseStr =
    spec.shape === 'round'
      ? `Ø${Math.round(spec.w * 100)} cm`
      : `${Math.round(spec.w * 100)}×${Math.round(spec.d * 100)} cm`;

  return {
    price: estPrice,
    basePrice,
    isEstimated: true,
    areaSqm: customArea,
    baseAreaSqm: baseArea,
    note: `Est. special carpet (${sizeStr}, ${customArea.toFixed(1)} m² vs std ${baseStr})`,
  };
}

let _woodBump = null;

function makeLinearBump(size, drawFn, repX = 4, repY = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function getWoodBumpTex() {
  if (_woodBump) return _woodBump;
  _woodBump = makeLinearBump(256, (ctx, s) => {
    ctx.fillStyle = '#848484';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 3) {
      ctx.strokeStyle = y % 6 === 0 ? '#9c9c9c' : '#6c6c6c';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.35, y + 2, s * 0.65, y - 2, s, y);
      ctx.stroke();
    }
  }, 2, 2);
  return _woodBump;
}

function detectFabricStyle(catalogItem, fin) {
  const n = (fin?.name || '').toLowerCase();
  const id = (catalogItem?.id || '').toLowerCase();
  if (n.includes('sheepskin')) return 'sheepskin';
  if (n.includes('velvet') || n.includes('djuparp')) return 'velvet';
  if (
    n.includes('gunnared') ||
    n.includes('nordvalla') ||
    n.includes('hillared') ||
    n.includes('knisa') ||
    n.includes('graphite') ||
    n.includes('anthracite') ||
    n.includes('tallmyra') ||
    n.includes('viarp') ||
    n.includes('fridtuna') ||
    n.includes('tonerud') ||
    id.includes('nevada') ||
    id.includes('bergmund') ||
    id.includes('newyork') ||
    id.includes('sense')
  ) {
    return 'melange';
  }
  return 'linen';
}

function detectRugStyle(catalogItem) {
  const id = (catalogItem?.id || '').toLowerCase();
  if (id.includes('salong') || id.includes('heritage')) return 'salon_heritage';
  if (id.includes('stockholm')) return 'flatweave_stockholm';
  if (id.includes('lohals')) return 'jute';
  if (id.includes('braid') || id.includes('olivia')) return 'braid_wool';
  return 'tufted_wool';
}

export function createFurnitureMesh(catalogItem, finishIndex = 0, customW = null, customD = null, opts = {}) {
  const fin = catalogItem.finishes[finishIndex] || catalogItem.finishes[0];
  const group = new THREE.Group();
  const w = customW || catalogItem.w;
  const d = customD || catalogItem.d;
  const { h, modelType } = catalogItem;
  const lampOn = opts.lampOn !== false;

  const makeBulbMat = (warmHex = fin.innerHex || '#ffe3b3', maxEmissive = 2.0, opacity = 1.0) => {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(lampOn ? warmHex : '#72706b'),
      emissive: new THREE.Color(warmHex),
      emissiveIntensity: lampOn ? maxEmissive : 0,
      roughness: 0.22,
      metalness: 0.02,
      transparent: opacity < 1.0,
      opacity,
    });
    mat.userData = { isLampMat: true, lampEmissiveOn: maxEmissive, lampOnHex: warmHex, lampOffHex: '#72706b' };
    return mat;
  };

  const isFabricShadeLamp =
    catalogItem.id === 'ikea-skaftet-arc' ||
    catalogItem.id === 'mio-grace-floor' ||
    catalogItem.id === 'mio-atelier-pendant' ||
    catalogItem.id === 'ikea-vindkast-pendant' ||
    catalogItem.id === 'mio-vega-table';

  const makeShadeMat = (shadeHex, innerHex = fin.innerHex || '#ffe3b5', maxEmissive = 0.55, roughness = 0.80) => {
    let mat;
    if (isFabricShadeLamp) {
      const shadeStyle = (fin.name || '').toLowerCase().includes('velvet') ? 'velvet' : 'linen';
      mat = createTextileMaterial({
        style: shadeStyle,
        color: shadeHex,
        repeatX: 4.5,
        repeatY: 1.8,
        bumpScale: 0.004,
        side: THREE.DoubleSide,
        emissive: innerHex,
        emissiveIntensity: lampOn ? maxEmissive : 0,
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(shadeHex),
        emissive: new THREE.Color(innerHex),
        emissiveIntensity: lampOn ? maxEmissive : 0,
        roughness,
        side: THREE.DoubleSide,
      });
    }
    mat.userData = { isLampMat: true, lampEmissiveOn: maxEmissive };
    return mat;
  };

  const attachLampLight = (lx, ly, lz, baseIntensity, dist = 9.5, decay = 1.5, warmHex = fin.innerHex || '#ffe1ae') => {
    const pt = new THREE.PointLight(new THREE.Color(warmHex), lampOn ? baseIntensity : 0, dist, decay);
    pt.position.set(lx, ly, lz);
    pt.visible = lampOn;
    pt.userData = { isLampLight: true, baseIntensity };
    group.add(pt);
    return pt;
  };

  const isWoodBed = modelType === 'bed' && (catalogItem.id.includes('malm') || catalogItem.id.includes('hemnes'));
  const isUpholstered =
    modelType === 'sofa' ||
    modelType === 'divan' ||
    modelType === 'divan_right' ||
    modelType === 'armchair' ||
    modelType === 'armchair_ottoman' ||
    (modelType === 'bed' && !isWoodBed);
  const isLeather = fin.name && fin.name.toLowerCase().includes('leather');
  const isWoodOrCase =
    isWoodBed ||
    modelType.includes('table') ||
    modelType.includes('coffee') ||
    modelType.includes('desk') ||
    modelType === 'dining_group_6' ||
    modelType === 'dining_group_8' ||
    modelType === 'chair' ||
    modelType === 'bergmund_chair' ||
    modelType === 'ekedalen_chair' ||
    modelType === 'salon_chair' ||
    modelType === 'pedestal_dining_table' ||
    modelType === 'sideboard' ||
    modelType === 'tv_bench' ||
    modelType === 'bookshelf' ||
    modelType === 'cube_shelf' ||
    modelType === 'dresser' ||
    modelType === 'coat_shelf';

  const fabricStyle = detectFabricStyle(catalogItem, fin);

  const mainMat = isUpholstered
    ? isLeather
      ? new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(fin.hex),
          roughness: 0.40,
          metalness: 0.02,
          clearcoat: 0.18,
          clearcoatRoughness: 0.36,
          envMapIntensity: 0.85,
        })
      : createTextileMaterial({ style: fabricStyle, color: fin.hex })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(fin.hex),
        roughness: isWoodOrCase ? 0.42 : 0.75,
        metalness: 0.03,
        bumpMap: isWoodOrCase ? getWoodBumpTex() : null,
        bumpScale: 0.0022,
        clearcoat: isWoodOrCase ? 0.2 : 0,
        clearcoatRoughness: 0.35,
        envMapIntensity: isWoodOrCase ? 0.95 : 0.75,
      });

  if (isUpholstered && !isLeather) {
    mainMat.userData.isTextile = true;
  }

  // Distinct cushion fabric (slightly brighter warp tone on seat & back cushions for sewn textile depth)
  const cushionMat =
    isUpholstered && !isLeather
      ? createTextileMaterial({
          style: fabricStyle,
          color: `#${new THREE.Color(fin.hex).lerp(new THREE.Color(0xffffff), 0.045).getHexString()}`,
        })
      : mainMat;
  if (cushionMat !== mainMat) cushionMat.userData.isTextile = true;

  const legMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(fin.legHex || fin.hex),
    roughness: 0.38,
    metalness: 0.22,
    envMapIntensity: 1.0,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e6eb,
    roughness: 0.14,
    metalness: 0.94,
    envMapIntensity: 1.55,
  });

  const addBox = (bw, bh, bd, px, py, pz, mat = mainMat) => {
    const geo = new THREE.BoxGeometry(bw, bh, bd);
    if (mat?.userData?.isTextile) {
      scaleBoxMetricUVs(geo, bw, bh, bd, 2.2);
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.castShadow = !catalogItem.walkable;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  if (modelType === 'sofa' || modelType === 'divan' || modelType === 'divan_right') {
    const legH = 0.14;
    const baseH = 0.18;
    const armW = 0.16;
    const backD = 0.20;
    const isDivan = modelType === 'divan' || modelType === 'divan_right';
    const mainD = isDivan ? 0.92 : d;

    // Legs
    const legOffsets = [
      [-w / 2 + 0.08, -d / 2 + 0.08],
      [w / 2 - 0.08, -d / 2 + 0.08],
      [-w / 2 + 0.08, -d / 2 + mainD - 0.08],
      [w / 2 - 0.08, -d / 2 + mainD - 0.08],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, legH, 10), legMat);
      leg.position.set(lx, legH / 2, lz);
      group.add(leg);
    }

    // Center sofa frame along back (-Z)
    const backZ = isDivan ? -d / 2 : -mainD / 2;
    const sofaCenterZ = backZ + mainD / 2;

    addBox(w, baseH, mainD, 0, legH + baseH / 2, sofaCenterZ);
    // Armrests
    addBox(armW, 0.44, mainD, -w / 2 + armW / 2, legH + baseH + 0.22, sofaCenterZ);
    addBox(armW, 0.44, mainD, w / 2 - armW / 2, legH + baseH + 0.22, sofaCenterZ);
    // Backrest
    addBox(w, h - legH - baseH, backD, 0, legH + baseH + (h - legH - baseH) / 2, backZ + backD / 2);

    // Seat cushions (3 cushions)
    const seatW = (w - armW * 2 - 0.04) / 3;
    for (let i = 0; i < 3; i++) {
      const cx = -w / 2 + armW + 0.02 + seatW * (i + 0.5);
      addBox(seatW - 0.015, 0.13, mainD - backD - 0.02, cx, legH + baseH + 0.065, sofaCenterZ + backD / 2, cushionMat);
      addBox(seatW - 0.02, 0.36, 0.14, cx, legH + baseH + 0.30, backZ + backD + 0.08, cushionMat);
    }

    if (isDivan) {
      // 'divan_right' = right side when sitting down facing +Z (which is -X!)
      const divanW = 0.96;
      const onNegX = modelType === 'divan_right';
      const divanX = onNegX ? -w / 2 + divanW / 2 : w / 2 - divanW / 2;
      const cushShift = onNegX ? armW / 2 : -armW / 2;
      addBox(divanW, baseH, d - mainD, divanX, legH + baseH / 2, d / 2 - (d - mainD) / 2);
      addBox(divanW - armW - 0.02, 0.13, d - mainD, divanX + cushShift, legH + baseH + 0.065, d / 2 - (d - mainD) / 2, cushionMat);
      const legFront = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, legH, 10), legMat);
      legFront.position.set(onNegX ? -w / 2 + 0.08 : w / 2 - 0.08, legH / 2, d / 2 - 0.08);
      group.add(legFront);
    }
  } else if (modelType === 'armchair_ottoman') {
    // Lounge chair at -Z + ottoman at +Z
    const chairD = 0.80;
    const cz = -d / 2 + chairD / 2;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.24, 0.28, 16), chromeMat);
    ped.position.set(0, 0.14, cz);
    group.add(ped);
    addBox(w - 0.08, 0.14, chairD - 0.14, 0, 0.36, cz);
    addBox(w - 0.12, 0.66, 0.14, 0, 0.72, cz - chairD / 2 + 0.12);
    addBox(0.11, 0.28, chairD - 0.22, -w / 2 + 0.08, 0.50, cz);
    addBox(0.11, 0.28, chairD - 0.22, w / 2 - 0.08, 0.50, cz);

    // Ottoman
    const oz = d / 2 - 0.22;
    const ped2 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.18, 0.26, 14), chromeMat);
    ped2.position.set(0, 0.13, oz);
    group.add(ped2);
    addBox(0.52, 0.12, 0.42, 0, 0.34, oz);
  } else if (modelType === 'table_rect' || modelType === 'coffee_rect') {
    const topT = 0.035;
    addBox(w, topT, d, 0, h - topT / 2, 0);
    const legH = h - topT;
    const legW = modelType === 'coffee_rect' ? 0.03 : 0.065;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(legW, legH, legW, sx * (w / 2 - 0.08), legH / 2, sz * (d / 2 - 0.08), legMat);
      }
    }
    if (modelType === 'table_rect') {
      // Subtle apron rails
      addBox(w - 0.18, 0.07, 0.03, 0, h - topT - 0.035, -d / 2 + 0.08);
      addBox(w - 0.18, 0.07, 0.03, 0, h - topT - 0.035, d / 2 - 0.08);
    }
  } else if (modelType === 'table_round' || modelType === 'coffee_round') {
    const r = w / 2;
    const topT = 0.035;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, topT, 32), mainMat);
    top.position.y = h - topT / 2;
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    if (modelType === 'table_round') {
      // Classic pedestal + 4 splayed feet
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, h - topT, 18), legMat);
      col.position.y = (h - topT) / 2;
      col.castShadow = true;
      group.add(col);
      addBox(r * 0.9, 0.05, 0.08, 0, 0.025, 0, legMat);
      addBox(0.08, 0.05, r * 0.9, 0, 0.025, 0, legMat);
    } else {
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, h - topT, 10), legMat);
        leg.position.set(Math.cos(a) * r * 0.62, (h - topT) / 2, Math.sin(a) * r * 0.62);
        group.add(leg);
      }
    }
  } else if (modelType === 'chair') {
    const seatH = 0.45;
    const isCompositeSeat = catalogItem.id.includes('odger');
    const seatMat = isCompositeSeat
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color(fin.seatHex || fin.hex),
          roughness: 0.72,
          envMapIntensity: 0.45,
        })
      : createTextileMaterial({ style: 'linen', color: fin.seatHex || fin.hex });
    if (!isCompositeSeat) seatMat.userData.isTextile = true;
    addBox(w - 0.02, 0.04, d - 0.02, 0, seatH, 0, seatMat);
    for (const sx of [-1, 1]) {
      addBox(0.035, seatH, 0.035, sx * (w / 2 - 0.04), seatH / 2, d / 2 - 0.04);
      addBox(0.035, h, 0.035, sx * (w / 2 - 0.04), h / 2, -d / 2 + 0.04);
    }
    // Classic slatted back
    addBox(w - 0.06, 0.09, 0.03, 0, h - 0.07, -d / 2 + 0.04);
    addBox(w - 0.06, 0.06, 0.03, 0, h - 0.25, -d / 2 + 0.04);
  } else if (modelType === 'bergmund_chair') {
    const seatH = 0.45;
    const seatMat = createTextileMaterial({
      style: 'melange',
      color: fin.seatHex || '#7e8286',
    });
    seatMat.userData.isTextile = true;
    // Upholstered seat & skirted cover + tapered upholstered backrest
    addBox(w - 0.02, 0.095, d - 0.04, 0, seatH - 0.01, 0.02, seatMat);
    addBox(w - 0.04, h - seatH + 0.04, 0.085, 0, seatH + (h - seatH) / 2 - 0.02, -d / 2 + 0.06, seatMat);
    for (const sx of [-1, 1]) {
      addBox(0.038, seatH - 0.04, 0.038, sx * (w / 2 - 0.055), (seatH - 0.04) / 2, d / 2 - 0.055, legMat);
      addBox(0.038, seatH - 0.04, 0.038, sx * (w / 2 - 0.055), (seatH - 0.04) / 2, -d / 2 + 0.055, legMat);
    }
  } else if (modelType === 'pedestal_dining_table') {
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc8a454,
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 1.35,
    });
    const topT = 0.040;
    // Chamfered architectural solid walnut/oak tabletop + recessed apron
    addBox(w, 0.024, d, 0, h - 0.012, 0);
    addBox(w - 0.036, 0.016, d - 0.036, 0, h - 0.032, 0, legMat);
    addBox(w - 0.42, 0.042, d - 0.34, 0, h - topT - 0.021, 0, legMat);

    // Twin fluted architectural cylinder pedestals + solid floor plinths + brass foot collars
    const pedOffset = w * 0.27;
    const pedH = h - topT - 0.055;
    for (const sx of [-1, 1]) {
      const px = sx * pedOffset;
      const plinth = addBox(0.32, 0.036, d * 0.56, px, 0.018, 0, legMat);
      plinth.castShadow = true;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.034, 24), brassMat);
      collar.position.set(px, 0.052, 0);
      group.add(collar);

      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.138, pedH, 24), legMat);
      core.position.set(px, 0.055 + pedH / 2, 0);
      core.castShadow = true;
      core.receiveShadow = true;
      group.add(core);

      // Vertical architectural flutes around pedestal
      for (let f = 0; f < 10; f++) {
        const a = (f / 10) * Math.PI * 2;
        const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, pedH - 0.03, 8), mainMat);
        flute.position.set(px + Math.cos(a) * 0.122, 0.055 + pedH / 2, Math.sin(a) * 0.122);
        flute.castShadow = true;
        group.add(flute);
      }
    }
    // Lower horizontal stretcher beam connecting twin pedestals
    addBox(pedOffset * 2, 0.055, 0.075, 0, 0.14, 0, legMat);
  } else if (modelType === 'salon_chair') {
    const seatTopY = 0.46;
    const cushionH = 0.075;
    const seatBottomY = seatTopY - cushionH;
    const fnLow = (fin.name || '').toLowerCase();
    const upStyle = fnLow.includes('velvet') ? 'velvet' : fnLow.includes('wool') ? 'melange' : 'linen';
    const seatMat = createTextileMaterial({
      style: upStyle,
      color: fin.seatHex || '#ded5c5',
    });
    seatMat.userData.isTextile = true;

    const brassTipMat = new THREE.MeshStandardMaterial({
      color: 0xc8a454,
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 1.3,
    });

    // 4 slim tapered solid-wood round legs with brushed brass ferrules
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lx = sx * (w / 2 - 0.065);
        const lz = sz * (d / 2 - 0.075);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.013, seatBottomY, 12), legMat);
        leg.position.set(lx, seatBottomY / 2 + 0.03, lz);
        leg.rotation.z = sx * -0.06;
        leg.rotation.x = sz * 0.06;
        leg.castShadow = true;
        leg.receiveShadow = true;
        group.add(leg);

        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.042, 10), brassTipMat);
        tip.position.set(lx + sx * 0.012, 0.021, lz + sz * 0.012);
        tip.rotation.z = sx * -0.06;
        tip.rotation.x = sz * 0.06;
        group.add(tip);
      }
    }

    // Wooden sub-frame + rounded upholstered salon cushion (matte fabric)
    addBox(w - 0.08, 0.032, d - 0.10, 0, seatBottomY + 0.016, 0.01, legMat);
    const seatPad = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.44, w * 0.45, cushionH, 24),
      seatMat
    );
    seatPad.position.set(0, seatTopY - cushionH / 2, 0.025);
    seatPad.scale.set(1.0, 1.0, 0.96);
    seatPad.castShadow = true;
    seatPad.receiveShadow = true;
    group.add(seatPad);

    // Smooth continuous swept U-arc upholstered backrest + sloped arm wings
    const segs = 28;
    const backArcH = h - seatTopY + 0.04;
    const thickness = 0.068;
    const rxi = w * 0.43 - thickness * 0.5;
    const rzi = d * 0.42 - thickness * 0.5;
    const rxo = w * 0.43 + thickness * 0.5;
    const rzo = d * 0.42 + thickness * 0.5;
    const baseZ = 0.03;
    const botY = seatTopY - 0.025;

    const stations = [];
    let arcDist = 0;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const ang = (t - 0.5) * Math.PI * 1.15;
      const topH = backArcH * (1 - 0.36 * Math.pow(Math.abs(t - 0.5) * 2, 1.8));
      const topY = botY + topH;
      const ix = Math.sin(ang) * rxi;
      const iz = -Math.cos(ang) * rzi + baseZ;
      const ox = Math.sin(ang) * rxo;
      const oz = -Math.cos(ang) * rzo + baseZ;
      if (s > 0) {
        const prev = stations[s - 1];
        arcDist += Math.hypot(ox - prev.ox, oz - prev.oz);
      }
      stations.push({ ix, iz, ox, oz, topY, arcDist });
    }

    const posArr = [];
    const uvArr = [];
    const pushTri = (ax, ay, az, au, av, bx, by, bz, bu, bv, cx, cy, cz, cu, cv) => {
      posArr.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      uvArr.push(au, av, bu, bv, cu, cv);
    };
    const pushQuad = (ax, ay, az, au, av, bx, by, bz, bu, bv, cx, cy, cz, cu, cv, dx, dy, dz, du, dv) => {
      pushTri(ax, ay, az, au, av, bx, by, bz, bu, bv, dx, dy, dz, du, dv);
      pushTri(bx, by, bz, bu, bv, cx, cy, cz, cu, cv, dx, dy, dz, du, dv);
    };

    const uvScale = 2.2;
    for (let s = 0; s < segs; s++) {
      const a = stations[s];
      const b = stations[s + 1];
      const u0 = a.arcDist * uvScale;
      const u1 = b.arcDist * uvScale;
      const v0 = 0;
      const v1a = (a.topY - botY) * uvScale;
      const v1b = (b.topY - botY) * uvScale;

      // Outer back wall (-N)
      pushQuad(a.ox, botY, a.oz, u0, v0, a.ox, a.topY, a.oz, u0, v1a, b.ox, b.topY, b.oz, u1, v1b, b.ox, botY, b.oz, u1, v0);
      // Inner curved seat-facing wall (+N)
      pushQuad(a.ix, botY, a.iz, u0, v0, b.ix, botY, b.iz, u1, v0, b.ix, b.topY, b.iz, u1, v1b, a.ix, a.topY, a.iz, u0, v1a);
      // Top smooth rounded rim (+Y)
      pushQuad(a.ix, a.topY, a.iz, u0, 0, b.ix, b.topY, b.iz, u1, 0, b.ox, b.topY, b.oz, u1, 0.15, a.ox, a.topY, a.oz, u0, 0.15);
      // Bottom rim (-Y)
      pushQuad(a.ix, botY, a.iz, u0, 0, a.ox, botY, a.oz, u0, 0.15, b.ox, botY, b.oz, u1, 0.15, b.ix, botY, b.iz, u1, 0);
    }
    // Close left/right arm-front end caps
    {
      const s0 = stations[0];
      pushQuad(s0.ix, botY, s0.iz, 0, 0, s0.ix, s0.topY, s0.iz, 0, 0.6, s0.ox, s0.topY, s0.oz, 0.15, 0.6, s0.ox, botY, s0.oz, 0.15, 0);
      const sN = stations[segs];
      pushQuad(sN.ox, botY, sN.oz, 0, 0, sN.ox, sN.topY, sN.oz, 0, 0.6, sN.ix, sN.topY, sN.iz, 0.15, 0.6, sN.ix, botY, sN.iz, 0.15, 0);
    }

    const shellGeo = new THREE.BufferGeometry();
    shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    shellGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    shellGeo.computeVertexNormals();
    const shell = new THREE.Mesh(shellGeo, seatMat);
    shell.castShadow = true;
    shell.receiveShadow = true;
    group.add(shell);
  } else if (modelType === 'ekedalen_chair') {
    const seatTopY = 0.48;
    const cushionH = 0.046;
    const apronH = 0.052;
    const seatBottomY = seatTopY - cushionH; // 0.434 m (wooden seat frame top)
    const apronBottomY = seatBottomY - apronH; // 0.382 m
    const legW = 0.033;
    const seatMat = createTextileMaterial({
      style: 'melange',
      color: fin.seatHex || '#b8b9bb',
    });
    seatMat.userData.isTextile = true;

    // Removable upholstered Orrsta/Hakebo seat cushion (subtle upper loft & bevel)
    addBox(w - 0.012, cushionH * 0.72, d - 0.055, 0, seatBottomY + cushionH * 0.36, 0.026, seatMat);
    addBox(w - 0.024, cushionH * 0.36, d - 0.070, 0, seatTopY - cushionH * 0.18, 0.026, seatMat);

    // Clean 4-sided wooden seat apron underneath cushion
    addBox(w - 0.034, apronH, 0.022, 0, apronBottomY + apronH / 2, d / 2 - 0.040, legMat);
    addBox(w - 0.034, apronH, 0.022, 0, apronBottomY + apronH / 2, -d / 2 + 0.068, legMat);
    for (const sx of [-1, 1]) {
      addBox(0.022, apronH, d - 0.095, sx * (w / 2 - 0.034), apronBottomY + apronH / 2, 0.014, legMat);
      // 2 front tapered square legs
      addBox(legW, seatBottomY, legW, sx * (w / 2 - 0.034), seatBottomY / 2, d / 2 - 0.042, legMat);
      // 2 rear legs subtly angled inward toward floor (rear leg continues into backrest)
      const rearLeg = new THREE.Mesh(new THREE.BoxGeometry(legW, seatBottomY + 0.01, 0.036), legMat);
      rearLeg.position.set(sx * (w / 2 - 0.034), seatBottomY / 2, -d / 2 + 0.055);
      rearLeg.rotation.x = 0.055;
      rearLeg.castShadow = true;
      rearLeg.receiveShadow = true;
      group.add(rearLeg);
    }

    // Tall gently curved & reclined EKEDALEN vertical-spindle backrest
    const backPivot = new THREE.Group();
    backPivot.position.set(0, seatBottomY, -d / 2 + 0.065);
    backPivot.rotation.x = -0.105;
    const backLen = h - seatBottomY + 0.012;
    const halfStileSpan = w / 2 - 0.034;

    for (const sx of [-1, 1]) {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.034, backLen, 0.026), mainMat);
      stile.position.set(sx * halfStileSpan, backLen / 2, 0);
      stile.castShadow = true;
      stile.receiveShadow = true;
      backPivot.add(stile);
    }

    // Subtle backward bow curve along X so top/bottom rails & 6 vertical slats cradle the back
    const curveZ = (nx) => -0.022 * (1 - nx * nx);
    const buildCurvedRail = (ry, rh, rd) => {
      const segs = 8;
      const innerW = halfStileSpan * 2 - 0.02;
      const segW = innerW / segs;
      for (let s = 0; s < segs; s++) {
        const u0 = -1 + (2 * s) / segs;
        const u1 = -1 + (2 * (s + 1)) / segs;
        const x0 = u0 * (innerW * 0.5);
        const x1 = u1 * (innerW * 0.5);
        const z0 = curveZ(u0);
        const z1 = curveZ(u1);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(segW + 0.004, rh, rd), mainMat);
        seg.position.set((x0 + x1) * 0.5, ry, (z0 + z1) * 0.5);
        seg.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
        seg.castShadow = true;
        seg.receiveShadow = true;
        backPivot.add(seg);
      }
    };

    const bottomRailY = 0.095;
    const topRailY = backLen - 0.018;
    buildCurvedRail(topRailY, 0.036, 0.022);
    buildCurvedRail(bottomRailY, 0.032, 0.022);

    // 6 slim vertical rectangular spindles (7 open gaps between the 2 outer stiles)
    const spindleH = topRailY - bottomRailY;
    const spindleMidY = (topRailY + bottomRailY) * 0.5;
    for (let i = 1; i <= 6; i++) {
      const nx = -1 + (2 * i) / 7;
      const sx = nx * (halfStileSpan - 0.012);
      const sz = curveZ(nx);
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.018, spindleH, 0.014), mainMat);
      slat.position.set(sx, spindleMidY, sz);
      slat.castShadow = true;
      slat.receiveShadow = true;
      backPivot.add(slat);
    }
    group.add(backPivot);
  } else if (modelType === 'bed') {
    const duvetHex = fin.duvetHex || '#f4f3ef';
    const duvetMat = createTextileMaterial({ style: 'cotton', color: duvetHex });
    duvetMat.userData.isTextile = true;
    const pillowHex = `#${new THREE.Color(duvetHex).lerp(new THREE.Color(0xffffff), 0.25).getHexString()}`;
    const pillowMat = createTextileMaterial({ style: 'cotton', color: pillowHex });
    pillowMat.userData.isTextile = true;
    const legH = 0.14;
    const baseH = 0.36;
    const mattH = 0.18;

    // Legs
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, legH, 10), chromeMat);
        leg.position.set(sx * (w / 2 - 0.10), legH / 2, sz * (d / 2 - 0.12));
        group.add(leg);
      }
    }
    // Headboard at -Z
    addBox(w + 0.04, h, 0.12, 0, h / 2, -d / 2 + 0.06);
    // Box spring base + mattress
    addBox(w, baseH, d - 0.12, 0, legH + baseH / 2, 0.06);
    addBox(w - 0.02, mattH, d - 0.14, 0, legH + baseH + mattH / 2, 0.06, duvetMat);

    // Duvet cover folded down from headboard + turned cuff + pillows
    const bedTop = legH + baseH + mattH;
    addBox(w + 0.02, 0.05, d * 0.65, 0, bedTop + 0.015, d * 0.16, duvetMat);
    addBox(w + 0.024, 0.026, 0.22, 0, bedTop + 0.044, -d * 0.08, pillowMat);
    const numPillows = w >= 1.5 ? 2 : 1;
    const pw = numPillows === 2 ? w * 0.38 : w * 0.62;
    for (let i = 0; i < numPillows; i++) {
      const px = numPillows === 2 ? (i === 0 ? -w * 0.23 : w * 0.23) : 0;
      addBox(pw, 0.12, 0.42, px, bedTop + 0.06, -d / 2 + 0.36, pillowMat);
    }
  } else if (modelType === 'sideboard' || modelType === 'tv_bench') {
    const legH = modelType === 'sideboard' ? 0.16 : 0.15;
    const bodyH = h - legH;
    addBox(w, bodyH, d, 0, legH + bodyH / 2, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, legH, 10), legMat);
        leg.position.set(sx * (w / 2 - 0.08), legH / 2, sz * (d / 2 - 0.06));
        group.add(leg);
      }
    }
    // Door/drawer seams & small knobs on front (+Z)
    const doors = 3;
    const dw = (w - 0.06) / doors;
    for (let i = 0; i < doors; i++) {
      const dx = -w / 2 + 0.03 + dw * (i + 0.5);
      addBox(dw - 0.018, bodyH - 0.05, 0.012, dx, legH + bodyH / 2, d / 2 + 0.005);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), chromeMat);
      knob.position.set(dx + dw * 0.32, legH + bodyH - 0.09, d / 2 + 0.018);
      group.add(knob);
    }
  } else if (modelType === 'dining_group_6') {
    // 190 x 105 cm Wilma table + 6 Wilma chairs tucked along both long sides
    const tw = 1.90;
    const td = 1.05;
    const th = 0.76;
    const topT = 0.035;
    addBox(tw, topT, td, 0, th - topT / 2, 0);
    const legH = th - topT;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(0.065, legH, 0.065, sx * (tw / 2 - 0.08), legH / 2, sz * (td / 2 - 0.08), legMat);
      }
    }
    addBox(tw - 0.18, 0.07, 0.03, 0, th - topT - 0.035, -td / 2 + 0.08);
    addBox(tw - 0.18, 0.07, 0.03, 0, th - topT - 0.035, td / 2 - 0.08);

    const seatMat = createTextileMaterial({ style: 'linen', color: fin.seatHex || fin.hex });
    seatMat.userData.isTextile = true;
    const cw = 0.45;
    const cd = 0.46;
    const ch = 1.00;
    const seatH = 0.45;
    for (const cx of [-0.58, 0, 0.58]) {
      for (const side of [-1, 1]) {
        const cz = side * (td / 2 + 0.16);
        const cg = new THREE.Group();
        cg.position.set(cx, 0, cz);
        if (side === -1) cg.rotation.y = Math.PI;
        const seatGeo = scaleBoxMetricUVs(new THREE.BoxGeometry(cw - 0.02, 0.04, cd - 0.02), cw - 0.02, 0.04, cd - 0.02, 2.2);
        const seat = new THREE.Mesh(seatGeo, seatMat);
        seat.position.set(0, seatH, 0);
        seat.castShadow = true;
        cg.add(seat);
        for (const sx of [-1, 1]) {
          const fl = new THREE.Mesh(new THREE.BoxGeometry(0.034, seatH, 0.034), mainMat);
          fl.position.set(sx * (cw / 2 - 0.04), seatH / 2, cd / 2 - 0.04);
          cg.add(fl);
          const bl = new THREE.Mesh(new THREE.BoxGeometry(0.034, ch, 0.034), mainMat);
          bl.position.set(sx * (cw / 2 - 0.04), ch / 2, -cd / 2 + 0.04);
          cg.add(bl);
        }
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.06, 0.09, 0.03), mainMat);
        b1.position.set(0, ch - 0.07, -cd / 2 + 0.04);
        cg.add(b1);
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.06, 0.06, 0.03), mainMat);
        b2.position.set(0, ch - 0.25, -cd / 2 + 0.04);
        cg.add(b2);
        // Flip chairs so backs point away from table
        cg.rotation.y = side === -1 ? 0 : Math.PI;
        group.add(cg);
      }
    }
  } else if (modelType === 'dining_group_8') {
    // 260 x 95 cm IKEA STRANDTORP extendable table + 8 upholstered BERGMUND chairs (3 per long side + 2 head ends)
    const tw = 2.60;
    const td = 0.95;
    const th = 0.75;
    const topT = 0.036;
    addBox(tw, topT, td, 0, th - topT / 2, 0);
    // Subtle extension-leaf joints across the STRANDTORP tabletop
    for (const lx of [-0.55, 0.55]) {
      addBox(0.008, 0.004, td - 0.02, lx, th + 0.001, 0, legMat);
    }
    const legH = th - topT;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(0.068, legH, 0.068, sx * (tw / 2 - 0.10), legH / 2, sz * (td / 2 - 0.08), legMat);
      }
    }
    addBox(tw - 0.22, 0.075, 0.03, 0, th - topT - 0.038, -td / 2 + 0.08, legMat);
    addBox(tw - 0.22, 0.075, 0.03, 0, th - topT - 0.038, td / 2 - 0.08, legMat);
    addBox(0.03, 0.075, td - 0.18, -tw / 2 + 0.10, th - topT - 0.038, 0, legMat);
    addBox(0.03, 0.075, td - 0.18, tw / 2 - 0.10, th - topT - 0.038, 0, legMat);

    const seatMat = createTextileMaterial({
      style: 'melange',
      color: fin.seatHex || '#7e8286',
    });
    seatMat.userData.isTextile = true;
    const cw = 0.48;
    const cd = 0.50;
    const ch = 0.96;
    const seatH = 0.45;
    const makeBergmundAt = (px, pz, rotY) => {
      const cg = new THREE.Group();
      cg.position.set(px, 0, pz);
      cg.rotation.y = rotY;
      const seatGeo = scaleBoxMetricUVs(new THREE.BoxGeometry(cw - 0.02, 0.095, cd - 0.04), cw - 0.02, 0.095, cd - 0.04, 2.2);
      const seat = new THREE.Mesh(seatGeo, seatMat);
      seat.position.set(0, seatH - 0.01, 0.02);
      seat.castShadow = true;
      seat.receiveShadow = true;
      cg.add(seat);
      const backGeo = scaleBoxMetricUVs(new THREE.BoxGeometry(cw - 0.04, ch - seatH + 0.04, 0.085), cw - 0.04, ch - seatH + 0.04, 0.085, 2.2);
      const back = new THREE.Mesh(backGeo, seatMat);
      back.position.set(0, seatH + (ch - seatH) / 2 - 0.02, -cd / 2 + 0.06);
      back.castShadow = true;
      back.receiveShadow = true;
      cg.add(back);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.036, seatH - 0.04, 0.036), legMat);
          leg.position.set(sx * (cw / 2 - 0.055), (seatH - 0.04) / 2, sz * (cd / 2 - 0.055));
          leg.castShadow = true;
          cg.add(leg);
        }
      }
      group.add(cg);
    };

    for (const cx of [-0.68, 0, 0.68]) {
      for (const side of [-1, 1]) {
        makeBergmundAt(cx, side * (td / 2 + 0.18), side === -1 ? 0 : Math.PI);
      }
    }
    for (const endSide of [-1, 1]) {
      makeBergmundAt(endSide * (tw / 2 + 0.18), 0, endSide === -1 ? Math.PI / 2 : -Math.PI / 2);
    }
  } else if (modelType === 'desk') {
    const topT = 0.03;
    const apronH = 0.11;
    addBox(w, topT, d, 0, h - topT / 2, 0);
    // Two slim under-desk drawer bays
    addBox(w - 0.10, apronH, d - 0.06, 0, h - topT - apronH / 2, 0);
    const legH = h - topT;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(0.04, legH, 0.04, sx * (w / 2 - 0.05), legH / 2, sz * (d / 2 - 0.05), legMat);
      }
    }
    for (const dx of [-w * 0.26, w * 0.26]) {
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.014, 0.02), chromeMat);
      pull.position.set(dx, h - topT - apronH / 2, d / 2 - 0.02);
      group.add(pull);
    }
  } else if (modelType === 'potted_plant' || modelType === 'potted_olive') {
    const potR = w / 2;
    const potH = modelType === 'potted_olive' ? 0.56 : 0.48;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(potR, potR * 0.72, potH, 22), mainMat);
    pot.position.y = potH / 2;
    pot.castShadow = true;
    pot.receiveShadow = true;
    group.add(pot);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(potR - 0.015, 0.022, 10, 24), mainMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = potH;
    group.add(rim);

    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(potR * 0.92, potR * 0.92, 0.04, 18),
      new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.95 })
    );
    soil.position.y = potH - 0.04;
    group.add(soil);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b533e, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(fin.leafHex || '#3f6a40'),
      roughness: 0.75,
    });

    const trunkH = h - potH - 0.25;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, trunkH, 8), trunkMat);
    trunk.position.y = potH + trunkH / 2;
    trunk.castShadow = true;
    group.add(trunk);

    // Multi-layered foliage canopy
    const puffs =
      modelType === 'potted_olive'
        ? [
            [0, h - 0.28, 0, 0.26],
            [-0.18, h - 0.42, 0.12, 0.20],
            [0.19, h - 0.36, -0.10, 0.22],
            [0.05, h - 0.18, 0.14, 0.18],
            [-0.12, h - 0.26, -0.16, 0.19],
          ]
        : [
            [0, h - 0.24, 0, 0.24],
            [-0.16, h - 0.38, 0.14, 0.19],
            [0.16, h - 0.44, -0.12, 0.19],
            [0.08, h - 0.56, 0.12, 0.16],
            [-0.10, h - 0.52, -0.10, 0.17],
          ];
    for (const [px, py, pz, pr] of puffs) {
      const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(pr, 1), leafMat);
      tuft.position.set(px, py, pz);
      tuft.castShadow = true;
      tuft.receiveShadow = true;
      group.add(tuft);
    }
  } else if (modelType === 'wall_tv') {
    const mountY = catalogItem.mountY || 1.05;
    const cy = mountY + h / 2;
    // Wall bracket behind TV (-Z side)
    const bracket = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.42, h * 0.35, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.5, metalness: 0.7 })
    );
    bracket.position.set(0, cy, -d / 2 + 0.02);
    group.add(bracket);

    // Slim bezel frame
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), mainMat);
    bezel.position.set(0, cy, 0.02);
    bezel.castShadow = true;
    group.add(bezel);

    // Glossy 65" OLED/QLED screen facing +Z into the room (playing music video when tvTexture is provided)
    const tvTex = opts.tvTexture || null;
    const screenMat = new THREE.MeshPhysicalMaterial({
      color: tvTex ? 0xffffff : 0x0e1116,
      map: tvTex,
      emissive: tvTex ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
      emissiveMap: tvTex,
      emissiveIntensity: tvTex ? 1.15 : 0,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25,
    });
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.03, h - 0.03),
      screenMat
    );
    screen.position.set(0, cy, 0.042);
    screen.userData.isTvScreen = true;
    group.add(screen);

    // Subtle colored ambient light cast from the TV screen onto TV bench & nearby floor
    const tvGlow = new THREE.PointLight(0x5588cc, tvTex ? 0.85 : 0, 4.2, 1.8);
    tvGlow.position.set(0, cy, 0.36);
    tvGlow.userData.isTvLight = true;
    group.add(tvGlow);
  } else if (modelType === 'rug_rect') {
    const rugStyle = detectRugStyle(catalogItem);
    const { map, bumpMap } = getRugTextures(rugStyle, fin.hex);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map,
      bumpMap,
      bumpScale: rugStyle === 'jute' ? 0.014 : 0.011,
      roughness: 1.0,
      metalness: 0.0,
      specularIntensity: 0.0,
      sheen: 0.0,
      clearcoat: 0.0,
      envMapIntensity: 0.0,
    });
    const rawGeo = new THREE.BoxGeometry(w, h, d);
    const geo = rugStyle === 'salon_heritage' ? rawGeo : scaleBoxMetricUVs(rawGeo, w, h, d, 1.35);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = h / 2 + 0.002;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (modelType === 'rug_round') {
    const rugStyle = detectRugStyle(catalogItem);
    const { map, bumpMap } = getRugTextures(rugStyle, fin.hex);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map,
      bumpMap,
      bumpScale: 0.011,
      roughness: 1.0,
      metalness: 0.0,
      specularIntensity: 0.0,
      sheen: 0.0,
      clearcoat: 0.0,
      envMapIntensity: 0.0,
    });
    const geo = new THREE.CylinderGeometry(w / 2, w / 2, h, 40);
    const uv = geo.attributes.uv;
    const uvScale = w * 1.15;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = h / 2 + 0.002;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (modelType === 'armchair') {
    const legH = 0.19;
    const seatH = 0.24;
    const armW = 0.11;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.014, legH, 10), legMat);
        leg.position.set(sx * (w / 2 - 0.09), legH / 2, sz * (d / 2 - 0.10));
        group.add(leg);
      }
    }
    addBox(w - 0.04, seatH, d - 0.06, 0, legH + seatH / 2, 0.02);
    // Wingback tall backrest + side wings at -Z
    const backH = h - legH - seatH;
    addBox(w - 0.06, backH, 0.16, 0, legH + seatH + backH / 2, -d / 2 + 0.10);
    // Rounded armrests
    addBox(armW, 0.28, d - 0.12, -w / 2 + armW / 2 + 0.02, legH + seatH + 0.13, 0.03);
    addBox(armW, 0.28, d - 0.12, w / 2 - armW / 2 - 0.02, legH + seatH + 0.13, 0.03);
    // Wing ears near top
    addBox(0.09, backH * 0.55, 0.20, -w / 2 + 0.07, h - backH * 0.28, -d / 2 + 0.20);
    addBox(0.09, backH * 0.55, 0.20, w / 2 - 0.07, h - backH * 0.28, -d / 2 + 0.20);
  } else if (modelType === 'alex_desk') {
    const topT = 0.034;
    const drawerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(fin.drawerHex || fin.hex),
      roughness: 0.45,
      metalness: 0.04,
    });
    addBox(w, topT, d, 0, h - topT / 2, 0);
    const pedW = 0.36;
    const pedH = h - topT;
    // Left ALEX 5-drawer pedestal
    const pedX = -w / 2 + pedW / 2 + 0.03;
    addBox(pedW, pedH, d - 0.03, pedX, pedH / 2, 0, drawerMat);
    for (let i = 0; i < 5; i++) {
      const dy = 0.08 + i * ((pedH - 0.08) / 5);
      addBox(pedW - 0.03, 0.008, 0.01, pedX, dy, d / 2 - 0.01, legMat);
    }
    // Right slender steel desk legs
    for (const sz of [-1, 1]) {
      addBox(0.04, pedH, 0.04, w / 2 - 0.06, pedH / 2, sz * (d / 2 - 0.06), legMat);
    }
  } else if (modelType === 'bookshelf') {
    const t = 0.024;
    // Outer frame + center upright divider + backboard (-Z)
    addBox(w, t, d, 0, h - t / 2, 0);
    addBox(w, 0.08, d - 0.02, 0, 0.04, 0.01);
    addBox(t, h, d, -w / 2 + t / 2, h / 2, 0);
    addBox(t, h, d, w / 2 - t / 2, h / 2, 0);
    addBox(t, h, d, 0, h / 2, 0);
    addBox(w - t * 2, h - 0.04, 0.014, 0, h / 2, -d / 2 + 0.007);

    const bookPalette = [0x3b5978, 0x9b4d3a, 0x5c755e, 0xd8c8a8, 0x2f343a, 0xc48b45];
    const shelves = 5;
    for (let s = 1; s <= shelves; s++) {
      const sy = 0.08 + s * ((h - 0.12) / (shelves + 1));
      addBox(w - t * 2, 0.02, d - 0.02, 0, sy, 0.006);
      // Decorative books on lower & mid shelves
      if (s <= 4) {
        for (const side of [-1, 1]) {
          const baseX = side * w * 0.25 - 0.18;
          for (let b = 0; b < 5; b++) {
            const bh = 0.18 + ((s * 7 + b * 3) % 4) * 0.022;
            const bMat = new THREE.MeshStandardMaterial({
              color: bookPalette[(s + b + (side > 0 ? 2 : 0)) % bookPalette.length],
              roughness: 0.72,
            });
            addBox(0.036, bh, d * 0.68, baseX + b * 0.048, sy + bh / 2 + 0.01, 0.02, bMat);
          }
        }
      }
    }
  } else if (modelType === 'cube_shelf') {
    const t = 0.036;
    const innerT = 0.018;
    // Thick outer KALLAX frame
    addBox(w, t, d, 0, t / 2, 0);
    addBox(w, t, d, 0, h - t / 2, 0);
    addBox(t, h - t * 2, d, -w / 2 + t / 2, h / 2, 0);
    addBox(t, h - t * 2, d, w / 2 - t / 2, h / 2, 0);
    // 3 interior horizontal + 3 interior vertical dividers -> 4x4 grid
    const spanW = w - t * 2;
    const spanH = h - t * 2;
    for (let i = 1; i <= 3; i++) {
      addBox(spanW, innerT, d - 0.008, 0, t + (spanH * i) / 4, 0);
      addBox(innerT, spanH, d - 0.008, -spanW / 2 + (spanW * i) / 4, h / 2, 0);
    }
    // Two fabric storage box inserts (DRÖNA) in bottom row
    const boxMat = createTextileMaterial({ style: 'melange', color: '#5f6368', bumpScale: 0.006 });
    boxMat.userData.isTextile = true;
    for (const col of [0, 2]) {
      const cx = -spanW / 2 + (spanW * (col + 0.5)) / 4;
      const cellW = spanW / 4 - 0.03;
      const cellH = spanH / 4 - 0.03;
      addBox(cellW, cellH, d - 0.03, cx, t + cellH / 2 + 0.01, 0.01, boxMat);
    }
  } else if (modelType === 'dresser') {
    addBox(w, h, d, 0, h / 2, 0);
    // Clean MALM / HEMNES drawer face lines on +Z
    const rows = w > 1.0 ? 3 : 3;
    const cols = w > 1.0 ? 2 : 1;
    const dw = (w - 0.04) / cols;
    const dh = (h - 0.08) / rows;
    for (let c = 0; c < cols; c++) {
      const cx = -w / 2 + 0.02 + dw * (c + 0.5);
      for (let r = 0; r < rows; r++) {
        const cy = 0.06 + dh * (r + 0.5);
        addBox(dw - 0.015, dh - 0.018, 0.012, cx, cy, d / 2 + 0.004);
      }
    }
  } else if (modelType === 'floor_lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.028, 24), mainMat);
    base.position.y = 0.014;
    base.castShadow = true;
    group.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, h - 0.32, 12), mainMat);
    pole.position.y = (h - 0.32) / 2;
    pole.castShadow = true;
    group.add(pole);
    // Tilted industrial shade + warm glowing inner bulb
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.08, w * 0.44, 0.34, 24, 1, true), mainMat);
    shade.material = mainMat.clone();
    shade.material.side = THREE.DoubleSide;
    shade.position.set(0.05, h - 0.22, 0);
    shade.rotation.z = -0.25;
    shade.castShadow = true;
    group.add(shade);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 12),
      makeBulbMat(fin.innerHex || '#ffe3b3', 2.4)
    );
    bulb.position.set(0.06, h - 0.26, 0);
    group.add(bulb);
    attachLampLight(0.14, h - 0.34, 0, 3.2, 9.5, 1.5);
  } else if (modelType === 'arc_lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.04, 24), mainMat);
    base.position.set(0, 0.02, -d * 0.34);
    base.castShadow = true;
    group.add(base);
    // Curved steel/brass arc reaching from back (-Z) to front (+Z)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.04, -d * 0.34),
      new THREE.Vector3(0, h * 0.58, -d * 0.32),
      new THREE.Vector3(0, h * 0.96, -d * 0.04),
      new THREE.Vector3(0, h * 0.98, d * 0.26),
      new THREE.Vector3(0, h * 0.88, d * 0.36),
    ]);
    const arcTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.015, 10, false), mainMat);
    arcTube.castShadow = true;
    group.add(arcTube);
    const shadeMat = makeShadeMat(fin.shadeHex || '#f4eee1', fin.innerHex || '#ffdfa8', 0.55, 0.78);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.26, 24, 1, true), shadeMat);
    shade.position.set(0, h * 0.80, d * 0.36);
    shade.castShadow = true;
    group.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), makeBulbMat(fin.innerHex || '#ffdfa8', 2.4));
    bulb.position.set(0, h * 0.78, d * 0.36);
    group.add(bulb);
    attachLampLight(0, h * 0.72, d * 0.36, 3.6, 10.5, 1.48);
  } else if (modelType === 'globe_floor_lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.025, 22), mainMat);
    base.position.y = 0.0125;
    base.castShadow = true;
    group.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, h - 0.14, 12), mainMat);
    pole.position.y = (h - 0.14) / 2;
    pole.castShadow = true;
    group.add(pole);
    const opalMat = makeBulbMat(fin.innerHex || '#fff0d4', 1.65);
    for (const [gx, gy, gz, r] of [
      [0, h - 0.10, 0, 0.095],
      [0.09, h - 0.38, 0.02, 0.082],
      [-0.08, h - 0.62, -0.02, 0.075],
    ]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, Math.hypot(gx, gz) || 0.02, 8), mainMat);
      arm.position.set(gx * 0.5, gy, gz * 0.5);
      arm.rotation.z = Math.PI / 2;
      group.add(arm);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 14), opalMat);
      orb.position.set(gx, gy, gz);
      group.add(orb);
    }
    attachLampLight(0, h - 0.34, 0, 3.4, 10.0, 1.5);
  } else if (modelType === 'shade_floor_lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.024, 22), legMat);
    base.position.y = 0.012;
    base.castShadow = true;
    group.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, h - 0.25, 12), legMat);
    pole.position.y = (h - 0.25) / 2;
    pole.castShadow = true;
    group.add(pole);
    const shadeMat = makeShadeMat(fin.hex, fin.innerHex || '#ffe1ae', 0.50, 0.82);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.34, w * 0.48, 0.32, 24, 1, true), shadeMat);
    shade.position.y = h - 0.17;
    shade.castShadow = true;
    group.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), makeBulbMat(fin.innerHex || '#ffe1ae', 2.2));
    bulb.position.y = h - 0.19;
    group.add(bulb);
    attachLampLight(0, h - 0.24, 0, 3.4, 10.0, 1.5);
  } else if (modelType === 'ceiling_chandelier') {
    const ceilY = 3.50;
    const dropY = ceilY - h;
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.035, 16), mainMat);
    canopy.position.y = ceilY - 0.018;
    group.add(canopy);
    const rodH = h - 0.16;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, rodH, 10), mainMat);
    rod.position.y = ceilY - rodH / 2 - 0.02;
    group.add(rod);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.36, 0.011, 10, 28), mainMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = dropY + 0.10;
    group.add(ring);
    const count = catalogItem.id.includes('simrishamn') ? 7 : 3;
    const opalMat = makeBulbMat(fin.innerHex || '#ffe5b8', 1.9);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const rRing = i === 0 && count === 7 ? 0 : w * 0.36;
      const gx = Math.cos(a) * rRing;
      const gz = Math.sin(a) * rRing;
      const gy = dropY + (i % 2 === 0 ? 0.06 : 0.15);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 14), opalMat);
      globe.position.set(gx, gy, gz);
      group.add(globe);
    }
    attachLampLight(0, dropY - 0.02, 0, 4.8, 13.0, 1.42);
  } else if (modelType === 'ceiling_drum') {
    const ceilY = 3.50;
    const dropY = ceilY - h;
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.03, 16), legMat);
    canopy.position.y = ceilY - 0.015;
    group.add(canopy);
    const cordH = h - 0.24;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, cordH, 8), legMat);
    cord.position.y = ceilY - cordH / 2 - 0.02;
    group.add(cord);
    const shadeMat = makeShadeMat(fin.hex, fin.innerHex || '#ffe4b5', 0.62, 0.84);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.46, w * 0.50, 0.28, 28, 1, true), shadeMat);
    drum.position.y = dropY + 0.14;
    drum.castShadow = true;
    group.add(drum);
    const diff = new THREE.Mesh(new THREE.CircleGeometry(w * 0.47, 24), makeBulbMat(fin.innerHex || '#ffe4b5', 1.3));
    diff.rotation.x = Math.PI / 2;
    diff.position.y = dropY + 0.02;
    group.add(diff);
    attachLampLight(0, dropY - 0.04, 0, 4.5, 12.5, 1.45);
  } else if (modelType === 'ceiling_dome') {
    const ceilY = 3.50;
    const dropY = ceilY - h;
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.03, 14), mainMat);
    canopy.position.y = ceilY - 0.015;
    group.add(canopy);
    const cordH = h - 0.20;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, cordH, 8), mainMat);
    cord.position.y = ceilY - cordH / 2 - 0.02;
    group.add(cord);
    const domeMat = mainMat.clone();
    domeMat.side = THREE.DoubleSide;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(w / 2, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
      domeMat
    );
    dome.position.y = dropY + 0.05;
    dome.castShadow = true;
    group.add(dome);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), makeBulbMat(fin.innerHex || '#ffdfa4', 2.4));
    bulb.position.y = dropY + 0.06;
    group.add(bulb);
    attachLampLight(0, dropY - 0.02, 0, 4.0, 11.5, 1.48);
  } else if (modelType === 'orb_lamp') {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.28, w * 0.30, 0.02, 16), legMat);
    foot.position.y = 0.01;
    group.add(foot);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(w * 0.48, 20, 16), makeBulbMat(fin.innerHex || '#ffe3b3', 1.75));
    orb.position.y = w * 0.48 + 0.01;
    group.add(orb);
    attachLampLight(0, w * 0.52, 0, 2.3, 8.0, 1.6);
  } else if (modelType === 'lantern_lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.46, w * 0.50, 0.045, 18), mainMat);
    base.position.y = 0.022;
    group.add(base);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.34, w * 0.42, h - 0.06, 16, 1, true),
      new THREE.MeshPhysicalMaterial({ color: 0xf6f8fc, transparent: true, opacity: 0.35, roughness: 0.08, side: THREE.DoubleSide })
    );
    glass.position.y = h * 0.52;
    group.add(glass);
    const filament = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), makeBulbMat(fin.innerHex || '#ffbe6b', 2.8));
    filament.position.y = h * 0.42;
    group.add(filament);
    attachLampLight(0, h * 0.55, 0, 1.85, 7.2, 1.65);
  } else if (modelType === 'table_lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.22, w * 0.28, h * 0.48, 18), mainMat);
    base.position.y = h * 0.24;
    base.castShadow = true;
    group.add(base);
    const shadeMat = makeShadeMat(fin.shadeHex || '#f1ebe0', fin.innerHex || '#ffe3b5', 0.58, 0.80);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.50, h * 0.44, 22, 1, true), shadeMat);
    shade.position.y = h * 0.74;
    shade.castShadow = true;
    group.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), makeBulbMat(fin.innerHex || '#ffe3b5', 2.2));
    bulb.position.y = h * 0.68;
    group.add(bulb);
    attachLampLight(0, h * 0.72, 0, 2.5, 8.8, 1.55);
  } else if (modelType === 'wall_sconce') {
    const mountY = catalogItem.mountY || 1.68;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.02, 16), mainMat);
    plate.rotation.x = Math.PI / 2;
    plate.position.set(0, mountY, -d / 2 + 0.015);
    group.add(plate);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, d * 0.62, 10), legMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, mountY, -d * 0.12);
    group.add(arm);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.14, 18, 1, true), mainMat);
    shade.material = mainMat.clone();
    shade.material.side = THREE.DoubleSide;
    shade.position.set(0, mountY - 0.02, d * 0.16);
    shade.rotation.x = -0.35;
    group.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), makeBulbMat(fin.innerHex || '#ffe0a8', 2.4));
    bulb.position.set(0, mountY - 0.05, d * 0.16);
    group.add(bulb);
    attachLampLight(0, mountY - 0.08, d * 0.25, 2.6, 8.5, 1.55);
  } else if (modelType === 'coat_shelf') {
    const mountY = catalogItem.mountY || 1.70;
    const shelfY = mountY + 0.18;
    // Left & right classic wall brackets with curved lower strut
    for (const sx of [-1, 1]) {
      const bx = sx * (w / 2 - 0.06);
      const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.016), legMat);
      backPlate.position.set(bx, mountY + 0.09, -d / 2 + 0.008);
      backPlate.castShadow = true;
      group.add(backPlate);

      const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, d - 0.02), legMat);
      armTop.position.set(bx, shelfY - 0.016, 0);
      armTop.castShadow = true;
      group.add(armTop);

      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, d * 0.88, 10), legMat);
      strut.position.set(bx, mountY + 0.075, -0.02);
      strut.rotation.x = Math.PI * 0.27;
      strut.castShadow = true;
      group.add(strut);
    }

    const addSlattedTier = (tierY) => {
      addBox(w - 0.02, 0.024, 0.032, 0, tierY, d / 2 - 0.022);
      addBox(w - 0.02, 0.024, 0.032, 0, tierY, -d / 2 + 0.026);
      for (let s = 0; s < 4; s++) {
        const sz = -d / 2 + 0.072 + s * ((d - 0.13) / 3);
        addBox(w - 0.06, 0.016, 0.024, 0, tierY + 0.002, sz);
      }
    };

    // Slatted wood hat shelf
    addSlattedTier(shelfY);

    // Matching same-width 2-tier floor shoe rack directly below coat hanger
    const shoeRackH = 0.32;
    for (const sx of [-1, 1]) {
      const fx = sx * (w / 2 - 0.032);
      for (const sz of [-1, 1]) {
        const fz = sz * (d / 2 - 0.032);
        addBox(0.026, shoeRackH, 0.026, fx, shoeRackH / 2, fz, legMat);
      }
      addBox(0.024, 0.020, d - 0.05, fx, 0.080, 0, legMat);
      addBox(0.024, 0.020, d - 0.05, fx, 0.250, 0, legMat);
      addBox(0.024, 0.022, d - 0.04, fx, shoeRackH - 0.011, 0, legMat);
    }
    addSlattedTier(0.080);
    addSlattedTier(0.250);

    // Back wooden peg rail + 6 classic double hooks
    addBox(w - 0.04, 0.065, 0.022, 0, mountY + 0.045, -d / 2 + 0.012);
    for (let hIdx = 0; hIdx < 6; hIdx++) {
      const hx = -w / 2 + 0.12 + hIdx * ((w - 0.24) / 5);
      const hookStem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.042, 8), legMat);
      hookStem.rotation.x = Math.PI / 2;
      hookStem.position.set(hx, mountY + 0.045, -d / 2 + 0.038);
      group.add(hookStem);
      const hookTip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), legMat);
      hookTip.position.set(hx, mountY + 0.056, -d / 2 + 0.056);
      group.add(hookTip);
    }

    // Lower chrome/brass hanging rail beneath shelf
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, w - 0.10, 12), legMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, mountY + 0.02, 0.02);
    rail.castShadow = true;
    group.add(rail);

    // Dynamic hanging coats sub-group driven by resident people count
    const coatGroup = new THREE.Group();
    coatGroup.userData = { isCoatRackCoats: true, w, mountY };
    populateCoatRackCoats(coatGroup, opts.coatCount ?? 1, w, mountY);
    group.add(coatGroup);
  }

  return group;
}

const COAT_PALETTE = [
  { hex: 0x2f3540, len: 0.92 }, // Charcoal wool overcoat
  { hex: 0xb5895a, len: 0.96 }, // Camel trench coat
  { hex: 0x23354d, len: 0.78 }, // Navy parka
  { hex: 0x475440, len: 0.80 }, // Olive field jacket
  { hex: 0x6b2f37, len: 0.94 }, // Burgundy wool coat
  { hex: 0x766c62, len: 0.88 }, // Warm taupe coat
  { hex: 0x3b4856, len: 0.84 }, // Slate jacket
];

export function populateCoatRackCoats(coatGroup, coatCount, w = 1.10, mountY = 1.70) {
  while (coatGroup.children.length > 0) {
    coatGroup.remove(coatGroup.children[0]);
  }
  const shown = Math.max(0, Math.min(COAT_PALETTE.length, Math.round(coatCount || 0)));
  if (shown === 0) return;

  const hangerMat = new THREE.MeshStandardMaterial({ color: 0xb48a5a, roughness: 0.42 });
  const hookMat = new THREE.MeshStandardMaterial({ color: 0xd0d5dd, roughness: 0.2, metalness: 0.85 });
  const usableW = Math.max(0.4, w - 0.30);

  for (let i = 0; i < shown; i++) {
    const spec = COAT_PALETTE[i % COAT_PALETTE.length];
    const t = shown === 1 ? 0.32 : i / (shown - 1);
    const cx = -usableW / 2 + t * usableW;
    const coatH = spec.len;
    const isHanger = i % 2 === 0;
    const hangZ = isHanger ? 0.02 : -0.04;
    const hangTopY = isHanger ? mountY + 0.02 : mountY + 0.045;

    const cg = new THREE.Group();
    cg.position.set(cx, 0, hangZ);
    cg.rotation.y = ((i % 3) - 1) * 0.09;

    // Metal hook + wooden hanger bar on rail positions
    if (isHanger) {
      const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 6), hookMat);
      hook.position.set(0, hangTopY - 0.02, 0);
      cg.add(hook);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.014), hangerMat);
      bar.position.set(0, hangTopY - 0.055, 0);
      cg.add(bar);
    }

    const coatMat = createTextileMaterial({
      style: i % 2 === 0 ? 'melange' : 'twill',
      color: `#${new THREE.Color(spec.hex).getHexString()}`,
      repeatX: 2.2,
      repeatY: 2.2,
    });

    const shoulderY = hangTopY - 0.09;
    // Collar / neck
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.07, 10), coatMat);
    collar.position.set(0, shoulderY + 0.02, 0);
    collar.scale.set(1, 1, 0.65);
    cg.add(collar);

    // Tapered coat body
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.115, coatH, 12), coatMat);
    body.position.set(0, shoulderY - coatH / 2, 0.008);
    body.scale.set(1.08, 1, 0.56);
    body.castShadow = true;
    body.receiveShadow = true;
    cg.add(body);

    // Hanging sleeves on left & right
    for (const sx of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, coatH * 0.56, 8), coatMat);
      sleeve.position.set(sx * 0.092, shoulderY - coatH * 0.28, 0.01);
      sleeve.rotation.z = sx * 0.08;
      sleeve.castShadow = true;
      cg.add(sleeve);
    }

    coatGroup.add(cg);
  }

  // Tidy pairs of shoes on the lower/upper shoe rack tiers based on resident count
  const SHOE_COLORS = [0x24262b, 0xeae6dc, 0x6b452c, 0x28384e, 0x565a5e, 0x704232];
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xe6e3dc, roughness: 0.85 });
  const shoePairs = Math.min(6, shown);
  const pairUsableW = Math.max(0.4, w - 0.28);
  for (let p = 0; p < shoePairs; p++) {
    const tierY = p % 2 === 0 ? 0.260 : 0.090;
    const slotIdx = Math.floor(p / 2);
    const tierCount = Math.ceil((shoePairs - (p % 2)) / 2);
    const px = tierCount === 1 ? -0.18 : -pairUsableW / 2 + (slotIdx / Math.max(1, tierCount - 1)) * pairUsableW * 0.88;
    const shoeMat = new THREE.MeshStandardMaterial({
      color: SHOE_COLORS[p % SHOE_COLORS.length],
      roughness: p % 3 === 1 ? 0.72 : 0.42,
    });
    const isBoot = p % 3 === 0;
    const upperH = isBoot ? 0.095 : 0.048;
    for (const side of [-1, 1]) {
      const sx = px + side * 0.046;
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.014, 0.21), soleMat);
      sole.position.set(sx, tierY + 0.007, 0.01);
      coatGroup.add(sole);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.068, upperH, 0.19), shoeMat);
      upper.position.set(sx, tierY + 0.014 + upperH / 2, 0.005);
      upper.castShadow = true;
      coatGroup.add(upper);
    }
  }
}
