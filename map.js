const colors = { fish: '#087369', shrimp: '#af5928', crab: '#72529d' };
const center = { lon: 107.7, lat: 15.3 };

export class AtlasMap {
  constructor(canvas, onSelect) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSelect = onSelect;
    this.records = [];
    this.features = [];
    this.scaleFactor = 1;
    this.pan = { x: 0, y: 0 };
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    canvas.addEventListener('pointerdown', event => this.startDrag(event));
    canvas.addEventListener('pointermove', event => this.move(event));
    canvas.addEventListener('pointerup', event => this.endDrag(event));
    canvas.addEventListener('pointercancel', () => { this.drag = null; });
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.width = width;
    this.height = height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  get scale() {
    return Math.min(this.height / 19.8, this.width / 14.5) * this.scaleFactor;
  }

  project(lon, lat) {
    return [
      this.width / 2 + (lon - center.lon) * this.scale * .96 + this.pan.x,
      this.height / 2 - (lat - center.lat) * this.scale + this.pan.y,
    ];
  }

  setRegion(region) {
    this.features = region.features;
    this.draw();
  }

  setRecords(records) {
    this.records = records;
    this.selected = null;
    this.draw();
  }

  select(record, centerOnPoint) {
    this.selected = record.id;
    if (centerOnPoint) {
      this.pan.x = (center.lon - record.lon) * this.scale * .96;
      this.pan.y = (record.lat - center.lat) * this.scale;
    }
    this.draw();
  }

  zoom(factor) {
    const previous = this.scaleFactor;
    this.scaleFactor = Math.max(.7, Math.min(previous * factor, 8));
    this.pan.x *= this.scaleFactor / previous;
    this.pan.y *= this.scaleFactor / previous;
    this.draw();
  }

  reset() {
    this.scaleFactor = 1;
    this.pan = { x: 0, y: 0 };
    this.draw();
  }

  closestPoint(x, y) {
    let bestDistance = 13;
    let closest;
    for (const item of this.records) {
      const [px, py] = this.project(item.record.lon, item.record.lat);
      const distance = Math.hypot(px - x, py - y);
      if (distance <= bestDistance) {
        bestDistance = distance;
        closest = item;
      }
    }
    return closest;
  }

  startDrag(event) {
    if (!event.isPrimary || event.button !== 0) return;
    this.drag = { x: event.clientX, y: event.clientY, startX: this.pan.x, startY: this.pan.y, moving: false };
    this.canvas.setPointerCapture(event.pointerId);
  }

  move(event) {
    if (!this.drag) {
      this.canvas.style.cursor = this.closestPoint(event.offsetX, event.offsetY) ? 'pointer' : '';
      return;
    }
    const dx = event.clientX - this.drag.x;
    const dy = event.clientY - this.drag.y;
    this.drag.moving ||= Math.hypot(dx, dy) > 4;
    if (this.drag.moving) {
      this.pan.x = this.drag.startX + dx;
      this.pan.y = this.drag.startY + dy;
      this.draw();
    }
  }

  endDrag(event) {
    const drag = this.drag;
    this.drag = null;
    if (!drag || drag.moving) return;
    const item = this.closestPoint(event.offsetX, event.offsetY);
    if (item) this.onSelect(item);
  }

  draw() {
    if (!this.width || !this.height) return;
    const ctx = this.ctx;
    ctx.fillStyle = '#d7eceb';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.strokeStyle = '#bfdedc';
    ctx.lineWidth = .65;
    const step = this.scale * 2;
    const marginX = this.width / 2 + this.pan.x;
    const marginY = this.height / 2 + this.pan.y;
    ctx.beginPath();
    for (let x = ((marginX % step) + step) % step; x < this.width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }
    for (let y = ((marginY % step) + step) % step; y < this.height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }
    ctx.stroke();

    for (const feature of this.features) {
      const geometry = feature.geometry;
      const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
      ctx.beginPath();
      for (const polygon of polygons) {
        for (const ring of polygon) {
          ring.forEach(([lon, lat], i) => {
            const [x, y] = this.project(lon, lat);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.closePath();
        }
      }
      ctx.fillStyle = feature.id === 'VNM' ? '#c3ddc1' : '#e9ede0';
      ctx.fill('evenodd');
      ctx.strokeStyle = '#b6ccc0';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.fillStyle = '#456864';
    ctx.font = '600 11px system-ui';
    for (const [label, lon, lat] of [['LÀO', 102.5, 19.6], ['CAMPUCHIA', 103.3, 13.2], ['VIỆT NAM', 107, 17], ['BIỂN ĐÔNG', 111.1, 14.4]]) {
      const [x, y] = this.project(lon, lat);
      ctx.fillText(label, x, y);
    }
    let highlighted;
    for (const item of this.records) {
      if (item.record.id === this.selected) highlighted = item;
      else this.drawPoint(item, false);
    }
    if (highlighted) this.drawPoint(highlighted, true);
  }

  drawPoint({ record, species }, highlighted) {
    const [x, y] = this.project(record.lon, record.lat);
    this.ctx.beginPath();
    this.ctx.arc(x, y, highlighted ? 7 : 4, 0, Math.PI * 2);
    this.ctx.fillStyle = colors[species.group];
    this.ctx.fill();
    this.ctx.lineWidth = highlighted ? 2.5 : 1.15;
    this.ctx.strokeStyle = '#fff';
    this.ctx.stroke();
  }
}
