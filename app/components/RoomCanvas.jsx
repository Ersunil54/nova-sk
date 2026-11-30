import { useCallback, useEffect, useRef, useState } from "react";

import { Canvas, FabricImage } from "fabric";

import { removeBackground } from "@imgly/background-removal";

import Product3DViewer from "./Product3DViewer";



const MAX_ROOM_IMAGE_SIZE = 10 * 1024 * 1024;
const ROOM_DB_NAME = "novask-room-designer";
const ROOM_STORE_NAME = "room-images";

const ROOM_3D_ANGLES = [
  { label: "Front", orbit: "0deg 75deg auto" },
  { label: "Side", orbit: "90deg 75deg auto" },
  { label: "Back", orbit: "180deg 75deg auto" },
  { label: "Other side", orbit: "270deg 75deg auto" },
];

function openRoomDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Browser storage is unavailable."));
      return;
    }
    const request = indexedDB.open(ROOM_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(ROOM_STORE_NAME)) {
        database.createObjectStore(ROOM_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open room storage."));
  });
}

async function saveRoomImageToStorage(blob) {
  const database = await openRoomDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ROOM_STORE_NAME, "readwrite");
    transaction.objectStore(ROOM_STORE_NAME).put(blob, "current-room");
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not save the room image."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("Saving the room image was cancelled."));
    };
  });
}

async function getSavedRoomImage() {
  const database = await openRoomDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ROOM_STORE_NAME, "readonly");
    const request = transaction.objectStore(ROOM_STORE_NAME).get("current-room");
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("Could not restore the room image."));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not read the saved room image."));
    };
  });
}

async function deleteSavedRoomImage() {
  const database = await openRoomDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ROOM_STORE_NAME, "readwrite");
    transaction.objectStore(ROOM_STORE_NAME).delete("current-room");
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not remove the saved room image."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("Removing the saved room image was cancelled."));
    };
  });
}

const SAVED_DESIGN_KEY = "current-design";

async function saveDesignToStorage(design) {
  const database = await openRoomDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ROOM_STORE_NAME, "readwrite");

    transaction.objectStore(ROOM_STORE_NAME).put(
      design,
      SAVED_DESIGN_KEY
    );

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(
        transaction.error ||
          new Error("Could not save the room design.")
      );
    };

    transaction.onabort = () => {
      database.close();
      reject(
        transaction.error ||
          new Error("Saving the room design was cancelled.")
      );
    };
  });
}

async function getSavedDesignFromStorage() {
  const database = await openRoomDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ROOM_STORE_NAME, "readonly");
    const request = transaction
      .objectStore(ROOM_STORE_NAME)
      .get(SAVED_DESIGN_KEY);

    request.onsuccess = () => resolve(request.result || null);

    request.onerror = () => {
      reject(
        request.error ||
          new Error("Could not load the saved room design.")
      );
    };

    transaction.oncomplete = () => database.close();

    transaction.onerror = () => {
      database.close();
      reject(
        transaction.error ||
          new Error("Could not read the saved room design.")
      );
    };
  });
}

const SAVED_DESIGNS_PREFIX = "saved-design:";

async function getAllSavedDesigns() {
  const database = await openRoomDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ROOM_STORE_NAME, "readonly");
    const store = transaction.objectStore(ROOM_STORE_NAME);
    const request = store.openCursor();
    const designs = [];

    request.onsuccess = () => {
      const cursor = request.result;

      if (!cursor) return;

      if (
        typeof cursor.key === "string" &&
        cursor.key.startsWith(SAVED_DESIGNS_PREFIX)
      ) {
        const design = cursor.value;

        designs.push({
          id: cursor.key.slice(SAVED_DESIGNS_PREFIX.length),
          name: design.name || "Untitled Design",
          savedAt: design.savedAt || "",
          furnitureCount: Array.isArray(design.furniture)
            ? design.furniture.length
            : 0,
        });
      }

      cursor.continue();
    };

    transaction.oncomplete = () => {
      database.close();
      designs.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      resolve(designs);
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not list saved designs."));
    };
  });
}

async function getSavedDesignById(id) {
  const database = await openRoomDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ROOM_STORE_NAME, "readonly");
    const request = transaction.objectStore(ROOM_STORE_NAME).get(`${SAVED_DESIGNS_PREFIX}${id}`);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("Could not open this saved design."));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not read the saved design."));
    };
  });
}

async function saveNamedDesignToStorage(id, design) {
  const database = await openRoomDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ROOM_STORE_NAME, "readwrite");
    transaction.objectStore(ROOM_STORE_NAME).put(design, `${SAVED_DESIGNS_PREFIX}${id}`);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error("Could not save this design.")); };
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error("Saving this design was cancelled.")); };
  });
}

async function deleteNamedDesignFromStorage(id) {
  const database = await openRoomDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ROOM_STORE_NAME, "readwrite");
    transaction.objectStore(ROOM_STORE_NAME).delete(`${SAVED_DESIGNS_PREFIX}${id}`);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error("Could not delete this design.")); };
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error("Deleting this design was cancelled.")); };
  });
}

const styles = `

.ns-root, .ns-root * { box-sizing: border-box; }

.ns-root {

  position: fixed;

  inset: 0;

  z-index: 2147483000;

  display: flex;

  flex-direction: column;

  overflow: hidden;

  background: #f5f5f4;

  color: #252525;

  font-family: Inter, Arial, sans-serif;

  font-size: 14px;

}

.ns-header {

  height: 62px;

  min-height: 62px;

  display: flex;

  align-items: center;

  justify-content: space-between;

  gap: 12px;

  padding: 0 20px;

  background: #fff;

  border-bottom: 1px solid #e7e5e4;

}

.ns-brand { display:flex; align-items:center; gap:10px; min-width:0; }

.ns-logo {

  width: 34px; height: 34px; display:grid; place-items:center;

  border-radius: 10px; background:#202020; color:#fff; font-weight:800;

}

.ns-heading { font-size:15px; font-weight:750; }

.ns-subheading { color:#888; font-size:11px; margin-top:3px; }

.ns-header-actions { display:flex; align-items:center; gap:8px; }

.ns-btn {

  border:1px solid #dedbd7; background:#fff; color:#292929;

  padding:9px 12px; border-radius:9px; cursor:pointer;

  font:inherit; font-weight:600; white-space:nowrap;

}

.ns-btn:hover { background:#f7f6f4; }

.ns-btn:disabled { opacity:.45; cursor:not-allowed; }

.ns-btn-primary { background:#252525; color:#fff; border-color:#252525; }

.ns-btn-primary:hover { background:#414141; }

.ns-workspace { flex:1; min-height:0; display:flex; overflow:hidden; }
.ns-design-panel { position:absolute; z-index:30; top:70px; right:12px; width:min(440px,calc(100vw - 24px)); max-height:75vh; overflow:auto; padding:16px; border:1px solid #e7e5e4; border-radius:12px; background:#fff; box-shadow:0 8px 30px #0002; }
.ns-design-row { display:flex; flex-direction:column; gap:7px; padding:11px 0; border-bottom:1px solid #eee; }
.ns-design-row-actions { display:flex; flex-wrap:wrap; gap:6px; }
.ns-design-input { width:100%; min-width:0; padding:9px 10px; border:1px solid #dedbd7; border-radius:8px; font:inherit; }
.ns-dimension-controls { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }

.ns-sidebar {

  width:355px; min-width:315px; display:flex; flex-direction:column;

  background:#fff; border-right:1px solid #e7e5e4; min-height:0;

}

.ns-tabs { display:flex; gap:4px; padding:12px; border-bottom:1px solid #eee; }

.ns-tab {

  flex:1; border:0; border-radius:8px; background:transparent;

  padding:10px 6px; color:#777; cursor:pointer; font:inherit;

  font-size:12px; font-weight:700;

}

.ns-tab.active { color:#222; background:#f0efed; }

.ns-sidebar-content { display:flex; flex:1; min-height:0; flex-direction:column; }

.ns-panel-top { padding:15px 14px 10px; }

.ns-panel-title { font-size:14px; font-weight:750; margin-bottom:4px; }

.ns-panel-description { color:#888; font-size:12px; line-height:1.5; }

.ns-search {

  width:100%; margin-top:12px; padding:10px 11px; border:1px solid #e2dfdc;

  border-radius:9px; font:inherit; outline:none; background:#fff;

}

.ns-search:focus { border-color:#777; }

.ns-product-grid {

  display:grid; grid-template-columns:repeat(2,minmax(0,1fr));

  gap:10px; padding:4px 12px 18px; overflow-y:auto; align-content:start;

}

.ns-product-card {

  min-width:0; padding:8px; border:1px solid #e9e6e2;

  border-radius:11px; background:#fff; cursor:pointer; text-align:left;

  color:inherit; font:inherit;

}

.ns-product-card:hover { border-color:#999; box-shadow:0 2px 10px #0000000a; }

.ns-product-card:disabled { cursor:default; opacity:.6; }

.ns-product-image {

  width:100%; aspect-ratio:1/1; object-fit:contain; display:block;

  border-radius:7px; background:#f7f6f4;

}

.ns-product-name {

  display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;

  overflow:hidden; font-size:12px; line-height:1.4; font-weight:650;

  margin-top:8px; min-height:34px;

}

.ns-product-price { color:#777; font-size:11px; margin-top:4px; }

.ns-add-hint { color:#777; font-size:10px; margin-top:7px; }
.ns-product-actions { display:flex; gap:6px; margin-top:9px; }
.ns-product-action { flex:1; min-width:0; padding:7px 5px; border:1px solid #dedbd7; border-radius:7px; background:#fff; color:#252525; cursor:pointer; font:inherit; font-size:11px; font-weight:600; }
.ns-product-action-primary { background:#252525; color:#fff; border-color:#252525; }
.ns-product-action:disabled { opacity:.5; cursor:not-allowed; }
.ns-header-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }

.ns-empty { padding:24px 16px; color:#777; line-height:1.6; font-size:13px; }

.ns-status {

  margin:10px 12px 0; padding:10px 11px; border-radius:8px;

  font-size:12px; line-height:1.5; overflow-wrap:anywhere;

}

.ns-status-error { background:#fff0f0; color:#a12222; }

.ns-status-info { background:#f3f2f0; color:#555; }

.ns-canvas-area {

  flex:1; min-width:0; min-height:0; display:flex; flex-direction:column;

  position:relative; overflow:hidden;

}

.ns-canvas-toolbar {

  min-height:54px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;

  padding:9px 14px; background:#fff; border-bottom:1px solid #e7e5e4;

}

.ns-toolbar-label { color:#777; font-size:12px; margin-right:3px; }

.ns-canvas-wrap {

  flex:1; min-height:0; min-width:0; position:relative; overflow:hidden;

  display:flex; align-items:center; justify-content:center; padding:16px;

  background-color:#efeeeb;

  background-image:radial-gradient(#d5d2cd 0.8px,transparent 0.8px);

  background-size:16px 16px;

}

.ns-canvas-frame {
  width:100%; height:100%; min-height:160px; position:relative;
  display:block; overflow:hidden;
}
.ns-canvas-frame .canvas-container {
  position:absolute !important; left:0 !important; top:0 !important;
  margin:0 !important; box-shadow:0 5px 25px #00000015;
}
.ns-canvas-frame:not(.ns-has-room) .canvas-container { visibility:hidden; }
.ns-room-placeholder {
  position:absolute; z-index:2; inset:0; margin:auto;
  width:min(100%,640px); min-height:300px; padding:28px;

  border:1px dashed #c8c4bd; border-radius:16px; background:#ffffffc9;

  display:flex; flex-direction:column; align-items:center; justify-content:center;

  text-align:center; gap:12px;

}

.ns-placeholder-icon { font-size:40px; }

.ns-placeholder-title { font-size:17px; font-weight:750; }

.ns-placeholder-copy { max-width:300px; line-height:1.6; color:#777; font-size:13px; }

.ns-footer {

  min-height:36px; display:flex; align-items:center; justify-content:space-between;

  gap:8px; padding:6px 14px; background:#fff; border-top:1px solid #e7e5e4;

  color:#777; font-size:11px;

}

.ns-width-input {

  width:70px; padding:7px; border:1px solid #dedbd7; border-radius:7px;

  font:inherit; background:#fff; color:#222;

}

.ns-file-input { display:none; }

.ns-loading { opacity:.65; pointer-events:none; }

.ns-viewer-panel { flex:1; min-height:0; overflow:auto; }

@media (max-width:800px) {

  .ns-header { padding:0 10px; height:54px; min-height:54px; }

  .ns-subheading { display:none; }

  .ns-heading { font-size:13px; }

  .ns-header-actions { gap:5px; }

  .ns-btn { padding:8px 9px; font-size:12px; }

  .ns-workspace { flex-direction:column; }

  .ns-sidebar {

    width:100%; min-width:0; height:44%; min-height:180px;

    border-right:0; border-bottom:1px solid #e7e5e4;

  }

  .ns-tabs { padding:7px 10px; }

  .ns-tab { padding:8px 4px; }

  .ns-panel-top { padding:9px 10px 6px; }

  .ns-panel-title { font-size:13px; }

  .ns-search { margin-top:8px; padding:8px; }

  .ns-product-grid { grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px; padding:4px 8px 10px; }

  .ns-product-card { padding:5px; }

  .ns-product-name { font-size:10px; min-height:28px; }

  .ns-product-price { font-size:10px; }

  .ns-add-hint { display:none; }

  .ns-canvas-toolbar { padding:7px; gap:5px; min-height:44px; }

  .ns-canvas-wrap { padding:7px; }

  .ns-footer { padding:6px 8px; }

}

@media (max-width:420px) {

  .ns-logo { width:29px; height:29px; }

  .ns-header { gap:6px; }

  .ns-header-actions .ns-btn { padding:7px; }

  .ns-product-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }

}

`;



async function trimTransparentPng(blob, padding = 10) {
  // Keep the model's transparent pixels but remove large transparent margins,
  // so Fabric's selection handles fit the visible furniture more closely.
  if (typeof createImageBitmap !== "function") return blob;
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return blob;
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let minX = bitmap.width;
    let minY = bitmap.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < bitmap.height; y += 1) {
      for (let x = 0; x < bitmap.width; x += 1) {
        if (pixels[(y * bitmap.width + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return blob;
    minX = Math.max(0, minX - padding);
    minY = Math.max(0, minY - padding);
    maxX = Math.min(bitmap.width - 1, maxX + padding);
    maxY = Math.min(bitmap.height - 1, maxY + padding);
    const cropped = document.createElement("canvas");
    cropped.width = maxX - minX + 1;
    cropped.height = maxY - minY + 1;
    const croppedContext = cropped.getContext("2d");
    if (!croppedContext) return blob;
    croppedContext.drawImage(bitmap, minX, minY, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
    return await new Promise((resolve) => cropped.toBlob((result) => resolve(result || blob), "image/png"));
  } catch (error) {
    console.warn("[NovaSK] Transparent model image could not be trimmed; using original render.", error);
    return blob;
  } finally {
    bitmap?.close?.();
  }
}

export default function RoomCanvas({ products = [] }) {

  const canvasElementRef = useRef(null);

  const canvasHostRef = useRef(null);

  const canvasRef = useRef(null);

  const roomImageRef = useRef(null);

  const roomUrlRef = useRef(null);

const historyRef = useRef([]);
const historyIndexRef = useRef(-1);
const historyBusyRef = useRef(false);
const historyTimerRef = useRef(null);
const retainedImageUrlsRef = useRef(new Set());
const HISTORY_LIMIT = 50;

  const resizeObserverRef = useRef(null);

  const fileInputRef = useRef(null);

  const pendingAddRef = useRef(false);
  const roomRestoreAttemptedRef = useRef(false);



  const [activeTab, setActiveTab] = useState("Furniture");

  const [search, setSearch] = useState("");

  const [roomLoaded, setRoomLoaded] = useState(false);

  const [canvasReady, setCanvasReady] = useState(false);

  const [busy, setBusy] = useState(false);

  const [status, setStatus] = useState("");

  const [statusType, setStatusType] = useState("info");

  const [selectedWidth, setSelectedWidth] = useState("1.0");

  const [selectedObject, setSelectedObject] = useState(null);

  const [furnitureCount, setFurnitureCount] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [savedDesigns, setSavedDesigns] = useState([]);
  const [showSavedDesigns, setShowSavedDesigns] = useState(false);
  const [designName, setDesignName] = useState("");
  const [activeDesignId, setActiveDesignId] = useState(null);
  const [roomWidthMeters, setRoomWidthMeters] = useState("5");
  const autoSaveTimerRef = useRef(null);
  const autoRestoreAttemptedRef = useRef(false);


  const filteredProducts = products.filter((product) => {
    const title = (product.title || "").toLowerCase();
    const handle = (product.handle || "").toLowerCase();

    // Temporary exclusions for non-furniture items in the current store.
    // Remove or adjust these keywords if you sell these products as furniture.
    const excludedKeywords = ["gift card", "ski wax", "snowboard"];
    if (excludedKeywords.some((keyword) => title.includes(keyword) || handle.includes(keyword))) {
      return false;
    }

    const searchText = search.trim().toLowerCase();
    if (!searchText) return true;

    return `${title} ${handle}`.includes(searchText);
  });



  const showStatus = useCallback((message, type = "info") => {

    setStatus(message);

    setStatusType(type);

  }, []);

const updateHistoryButtons = useCallback(() => {
  setCanUndo(historyIndexRef.current > 0);
  setCanRedo(
    historyIndexRef.current >= 0 &&
    historyIndexRef.current < historyRef.current.length - 1
  );
}, []);

  const updateFurnitureCount = useCallback(() => {

    const canvas = canvasRef.current;

    if (!canvas) return;

    const count = canvas.getObjects().filter((object) => object.novaskFurniture).length;

    setFurnitureCount(count);

  }, []);

const captureFurnitureSnapshot = useCallback(() => {
  const canvas = canvasRef.current;
  if (!canvas || historyBusyRef.current) return;

  const customProperties = [
    "novaskFurniture",
    "novaskIs3DRender",
    "novaskProductId",
    "novaskProductTitle",
    "novaskVariantId",
    "novaskAvailableForSale",
    "novaskModelUrl",
    "novaskCameraOrbit",
    "novaskWidthMeters",
  ];

  const objects = canvas
    .getObjects()
    .filter((object) => object.novaskFurniture)
    .map((object) => object.toObject(customProperties));

  const snapshot = JSON.stringify(objects);
  const history = historyRef.current;
  const currentIndex = historyIndexRef.current;

  // Don't create duplicate history entries.
  if (history[currentIndex] === snapshot) return;

  // Discard redo history after a new edit.
  historyRef.current = history.slice(0, currentIndex + 1);
  historyRef.current.push(snapshot);

  // Keep the most recent 50 states.
  if (historyRef.current.length > HISTORY_LIMIT) {
    historyRef.current.shift();
  }

  historyIndexRef.current = historyRef.current.length - 1;
  updateHistoryButtons();
}, [updateHistoryButtons]);

const scheduleFurnitureSnapshot = useCallback(() => {
  if (historyBusyRef.current) return;

  if (historyTimerRef.current) {
    window.clearTimeout(historyTimerRef.current);
  }

  historyTimerRef.current = window.setTimeout(() => {
    historyTimerRef.current = null;
    captureFurnitureSnapshot();
  }, 150);
}, [captureFurnitureSnapshot]);

const restoreFurnitureSnapshot = useCallback(async (targetIndex) => {
  const canvas = canvasRef.current;
  const history = historyRef.current;

  if (
    !canvas ||
    historyBusyRef.current ||
    targetIndex < 0 ||
    targetIndex >= history.length
  ) {
    return;
  }

  historyBusyRef.current = true;
  setBusy(true);

  try {
    const savedObjects = JSON.parse(history[targetIndex]);

    // Only remove furniture; preserve the room photo and other canvas state.
    const existingFurniture = canvas
      .getObjects()
      .filter((object) => object.novaskFurniture);

    existingFurniture.forEach((object) => canvas.remove(object));

    for (const savedObject of savedObjects) {
      const restoredObject = await FabricImage.fromObject(savedObject);
      canvas.add(restoredObject);
      canvas.bringObjectToFront(restoredObject);
    }

    canvas.discardActiveObject();
    canvas.requestRenderAll();

    historyIndexRef.current = targetIndex;
    setSelectedObject(null);
    updateFurnitureCount();
    updateHistoryButtons();
  } catch (error) {
    console.error("[NovaSK] Could not restore editing history:", error);
    showStatus(
      "Could not restore this edit. One of the furniture images may no longer be available.",
      "error"
    );
  } finally {
    historyBusyRef.current = false;
    setBusy(false);
  }
}, [showStatus, updateFurnitureCount, updateHistoryButtons]);

const undoFurniture = useCallback(() => {
  if (historyIndexRef.current > 0) {
    void restoreFurnitureSnapshot(historyIndexRef.current - 1);
  }
}, [restoreFurnitureSnapshot]);

const redoFurniture = useCallback(() => {
  if (historyIndexRef.current < historyRef.current.length - 1) {
    void restoreFurnitureSnapshot(historyIndexRef.current + 1);
  }
}, [restoreFurnitureSnapshot]);





  const updateSelectedObject = useCallback(() => {

    const canvas = canvasRef.current;

    if (!canvas) return;



    const active = canvas.getActiveObject();

    if (active?.novaskFurniture) {

      setSelectedObject(active);

      const width = Number(active.novaskWidthMeters);

      if (Number.isFinite(width) && width > 0) {

        setSelectedWidth(width.toFixed(1));

      }

    } else {

      setSelectedObject(null);

    }

  }, []);



  // Initialise Fabric once and resize it to the available editor area.

  useEffect(() => {

    if (!canvasElementRef.current || !canvasHostRef.current) return;



    let disposed = false;



    const canvas = new Canvas(canvasElementRef.current, {

      width: 800,

      height: 600,

      backgroundColor: "#ffffff",

      preserveObjectStacking: true,

      selection: true,

      stopContextMenu: true,

    });



    canvasRef.current = canvas;



    canvas.on("selection:created", updateSelectedObject);

    canvas.on("selection:updated", updateSelectedObject);

    canvas.on("selection:cleared", updateSelectedObject);

    canvas.on("object:modified", updateSelectedObject);

    canvas.on("object:added", updateFurnitureCount);

    canvas.on("object:removed", updateFurnitureCount);

    canvas.on("object:added", scheduleFurnitureSnapshot);
canvas.on("object:removed", scheduleFurnitureSnapshot);
canvas.on("object:modified", scheduleFurnitureSnapshot);



    const resizeCanvas = () => {

      if (disposed || !canvasHostRef.current) return;



      const host = canvasHostRef.current;

      const width = Math.max(200, host.clientWidth);

      const height = Math.max(160, host.clientHeight);



      canvas.setDimensions({ width, height });



      const roomImage = roomImageRef.current;

      if (roomImage) {

        fitRoomImage(roomImage, width, height);

        canvas.requestRenderAll();

      } else {

        canvas.requestRenderAll();

      }

    };



    resizeObserverRef.current = new ResizeObserver(resizeCanvas);

    resizeObserverRef.current.observe(canvasHostRef.current);



    requestAnimationFrame(() => {

      if (disposed) return;

      resizeCanvas();

      setCanvasReady(true);

    });



    return () => {

      disposed = true;

      resizeObserverRef.current?.disconnect();

      resizeObserverRef.current = null;



      if (roomUrlRef.current) {

        URL.revokeObjectURL(roomUrlRef.current);

        roomUrlRef.current = null;

      }


      if (historyTimerRef.current) {
  window.clearTimeout(historyTimerRef.current);
  historyTimerRef.current = null;
}
      if (autoSaveTimerRef.current) { window.clearTimeout(autoSaveTimerRef.current); autoSaveTimerRef.current = null; }

retainedImageUrlsRef.current.forEach((url) => {
  URL.revokeObjectURL(url);
});
retainedImageUrlsRef.current.clear();
      canvas.dispose();

      canvasRef.current = null;

    };

}, [
  updateFurnitureCount,
  updateSelectedObject,
  scheduleFurnitureSnapshot,
]);

useEffect(() => {
  if (canvasReady && historyIndexRef.current === -1) {
    captureFurnitureSnapshot();
  }
// }, [canvasReady, captureFurnitureSnapshot]);
}, [busy, showStatus, updateFurnitureCount, captureFurnitureSnapshot]);

  // Keep the room background covering the canvas while preserving its aspect ratio.

  const fitRoomImage = useCallback((image, canvasWidth, canvasHeight) => {

    if (!image) return;



    const imageWidth = image.width || 1;

    const imageHeight = image.height || 1;

    // Cover the canvas while preserving the room photo's aspect ratio.
    // A small amount of cropping is preferable to leaving white gaps.
    const scale = Math.max(canvasWidth / imageWidth, canvasHeight / imageHeight);

    image.set({
      originX: "left",
      originY: "top",
      scaleX: scale,
      scaleY: scale,
      left: (canvasWidth - imageWidth * scale) / 2,
      top: (canvasHeight - imageHeight * scale) / 2,
      selectable: false,

      evented: false,

      hasControls: false,

      hasBorders: false,

    });

    image.setCoords();

  }, []);

  // Restore the last uploaded room photo after a refresh, using IndexedDB.
  useEffect(() => {
    if (!canvasReady || roomRestoreAttemptedRef.current) return;
    roomRestoreAttemptedRef.current = true;
    let cancelled = false;

    (async () => {
      try {
        const savedBlob = await getSavedRoomImage();
        if (!savedBlob || cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;

        const imageUrl = URL.createObjectURL(savedBlob);
        const image = await FabricImage.fromURL(imageUrl);
        if (cancelled) {
          URL.revokeObjectURL(imageUrl);
          return;
        }

        if (roomUrlRef.current) URL.revokeObjectURL(roomUrlRef.current);
        roomUrlRef.current = imageUrl;
        fitRoomImage(image, canvas.getWidth(), canvas.getHeight());
        image.set({ novaskRoomBackground: true });
        roomImageRef.current = image;
        canvas.add(image);
        canvas.sendObjectToBack(image);
        canvas.getObjects()
          .filter((object) => object.novaskFurniture)
          .forEach((object) => canvas.bringObjectToFront(object));
        canvas.requestRenderAll();
        setRoomLoaded(true);
        showStatus("Your saved room image has been restored.");
      } catch (error) {
        console.warn("[NovaSK] Could not restore saved room image:", error);
      }
    })();

    return () => { cancelled = true; };
  }, [canvasReady, fitRoomImage, showStatus]);

  const uploadRoom = useCallback(async (file) => {

    if (!file) return;



    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {

      showStatus("Please upload a JPG, PNG, or WEBP room image.", "error");

      return;

    }



    if (file.size > MAX_ROOM_IMAGE_SIZE) {

      showStatus("Room image must be 10 MB or smaller.", "error");

      return;

    }



    const canvas = canvasRef.current;

    if (!canvas) {

      showStatus("The editor is still loading. Please try again.", "error");

      return;

    }



    setBusy(true);

    showStatus("Loading your room image…");



    try {

      const imageUrl = URL.createObjectURL(file);

      const image = await FabricImage.fromURL(imageUrl);



      if (roomUrlRef.current) URL.revokeObjectURL(roomUrlRef.current);

      roomUrlRef.current = imageUrl;



      const width = canvas.getWidth();

      const height = canvas.getHeight();



      // Remove the previous room background but keep furniture already placed.

      const previousRoom = roomImageRef.current;

      if (previousRoom) canvas.remove(previousRoom);



      fitRoomImage(image, width, height);

      image.set({ novaskRoomBackground: true });



      roomImageRef.current = image;

      canvas.add(image);

      canvas.sendObjectToBack(image);



      // Put the room behind all furniture objects.

      const furniture = canvas.getObjects().filter((object) => object.novaskFurniture);

      for (const object of furniture) canvas.bringObjectToFront(object);



      canvas.requestRenderAll();

      setRoomLoaded(true);

      try {
        await saveRoomImageToStorage(file);
      } catch (storageError) {
        console.warn("[NovaSK] Room image could not be saved for the next visit:", storageError);
      }
      showStatus("Room image loaded and saved in this browser. Select a product to place furniture.");

    } catch (error) {

      console.error("[NovaSK] Room image upload failed:", error);

      showStatus("Could not load that image. Please try another file.", "error");

    } finally {

      setBusy(false);

    }

  }, [fitRoomImage, showStatus]);



  const addFurniture = useCallback(async (product) => {

    const canvas = canvasRef.current;

    if (!canvas || pendingAddRef.current) return;



    if (!product?.imageUrl) {

      showStatus("This product does not have an image to add.", "error");

      return;

    }



    pendingAddRef.current = true;

    setBusy(true);

    showStatus(`Preparing ${product.title}…`);



    let displayUrl = product.imageUrl;

    let generatedUrl = null;



    try {

      // Background removal is best-effort. If it fails, use the original image.

      try {

        const response = await removeBackground(product.imageUrl);

        if (response instanceof Blob) {

          generatedUrl = URL.createObjectURL(response);

          displayUrl = generatedUrl;

        }

      } catch (error) {

        console.warn("[NovaSK] Background removal unavailable; using original image.", error);

      }



      const image = await FabricImage.fromURL(displayUrl, {

        crossOrigin: "anonymous",

      });



      if (!image.width || !image.height) {

        throw new Error("The product image has no dimensions.");

      }



      const canvasWidth = canvas.getWidth();

      const canvasHeight = canvas.getHeight();



      // Use the product's stated width, if supplied, as an approximate scale.

      const requestedWidth = Number(product.widthMeters);

      const roomReferenceWidth = canvasWidth * 0.32;

      const approximateScale =

        Number.isFinite(requestedWidth) && requestedWidth > 0

          ? Math.min(roomReferenceWidth / image.width, 1.2)

          : Math.min(240 / image.width, 1.2);



      const initialWidth = Math.min(image.width * approximateScale, canvasWidth * 0.42);

      const scale = initialWidth / image.width;



      image.set({

        left: canvasWidth / 2,

        top: canvasHeight / 2,

        originX: "center",

        originY: "center",

        scaleX: scale,

        scaleY: scale,

        angle: 0,

        cornerStyle: "circle",

        cornerColor: "#ffffff",

        cornerStrokeColor: "#242424",

        borderColor: "#242424",

        transparentCorners: false,

        padding: 3,

        objectCaching: false,

        lockUniScaling: true,

        hasRotatingPoint: true,

        novaskFurniture: true,

        novaskProductId: product.id,

        novaskProductTitle: product.title,

        novaskVariantId: product.variantId || "",
        novaskAvailableForSale: product.availableForSale ?? false,

        novaskWidthMeters:

          Number.isFinite(requestedWidth) && requestedWidth > 0

            ? requestedWidth

            : 1,

      });



      canvas.add(image);

      canvas.setActiveObject(image);

      canvas.bringObjectToFront(image);

      canvas.requestRenderAll();



      setSelectedObject(image);

      setSelectedWidth(Number(image.novaskWidthMeters).toFixed(1));

      updateFurnitureCount();

      showStatus(

        generatedUrl

          ? `${product.title} added with background removed.`

          : `${product.title} added. You can drag, resize, or rotate it.`,

      );

    } catch (error) {

      console.error("[NovaSK] Could not add furniture:", error);

      showStatus(

        "Could not add this product image. Check that its Shopify image is accessible.",

        "error",

      );

    } finally {

      if (generatedUrl) URL.revokeObjectURL(generatedUrl);

      pendingAddRef.current = false;

      setBusy(false);

    }

  }, [showStatus, updateFurnitureCount]);



  const place3DModelInRoom = useCallback(async ({ blob, product, cameraOrbit }) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      showStatus("The room editor is still loading. Please try again.", "error");
      return false;
    }
    if (!roomImageRef.current) {
      showStatus("Upload a room photo first, then place the 3D model in the room.", "error");
      return false;
    }
    if (!(blob instanceof Blob) || !blob.type.includes("png")) {
      showStatus("The 3D viewer did not return a valid PNG image.", "error");
      return false;
    }

    setBusy(true);
    showStatus(`Preparing ${product?.title || "3D model"} for the room…`);
    let imageUrl;
    try {
      const trimmedBlob = await trimTransparentPng(blob);
imageUrl = URL.createObjectURL(trimmedBlob);
retainedImageUrlsRef.current.add(imageUrl);

const image = await FabricImage.fromURL(imageUrl);
      if (!image.width || !image.height) throw new Error("The captured model image is empty.");

      const canvasWidth = canvas.getWidth();
      const canvasHeight = canvas.getHeight();
      const maxWidth = canvasWidth * 0.36;
      const maxHeight = canvasHeight * 0.48;
      const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1.5);
      const initialWidthMeters = Number(product?.widthMeters);

      image.set({
        left: canvasWidth * 0.58,
        top: canvasHeight * 0.62,
        originX: "center",
        originY: "center",
        scaleX: scale,
        scaleY: scale,
        angle: 0,
        cornerStyle: "circle",
        cornerColor: "#ffffff",
        cornerStrokeColor: "#242424",
        borderColor: "#242424",
        transparentCorners: false,
        padding: 3,
        objectCaching: false,
        lockUniScaling: true,
        hasRotatingPoint: true,
        novaskFurniture: true,
        novaskIs3DRender: true,
        novaskProductId: product?.id || "",
        novaskProductTitle: product?.title || "3D product",
        novaskVariantId: product?.variantId || "",
        novaskAvailableForSale: product?.availableForSale ?? false,
        novaskModelUrl: product?.modelUrl || "",
        novaskCameraOrbit: cameraOrbit || "",
        novaskWidthMeters: Number.isFinite(initialWidthMeters) && initialWidthMeters > 0 ? initialWidthMeters : 1,
      });

      canvas.add(image);
      canvas.bringObjectToFront(image);
      canvas.setActiveObject(image);
      image.setCoords();
      canvas.requestRenderAll();
      setSelectedObject(image);
      setSelectedWidth(Number(image.novaskWidthMeters).toFixed(1));
      updateFurnitureCount();
      showStatus(`${product?.title || "3D model"} placed in the room as a transparent image. You can drag, resize, rotate, or delete it.`);
      return true;
    } catch (error) {
      console.error("[NovaSK] Could not place 3D model in room:", error);
      showStatus("Could not place this 3D model. Try capturing it again or use a smaller GLB file.", "error");
      return false;
    } finally {
      // if (imageUrl) URL.revokeObjectURL(imageUrl);
      setBusy(false);
    }
  }, [showStatus, updateFurnitureCount]);

  // Re-render a placed 3D product from its original GLB at another camera angle.
  // The new PNG replaces the old snapshot while preserving its position, size, and rotation.
  const changeSelected3DAngle = useCallback(async (orbit) => {
    const canvas = canvasRef.current;
    const selected = canvas?.getActiveObject();

    if (!canvas || !selected?.novaskIs3DRender) {
      showStatus("Select a placed 3D product in the room first.", "error");
      return;
    }

    const modelUrl = selected.novaskModelUrl;
    if (!modelUrl) {
      showStatus("This item has no original GLB URL. Place it again from the 3D Viewer.", "error");
      return;
    }

    setBusy(true);
    showStatus(`Rendering ${orbit.split(" ")[0]} view…`);

    let viewer;
    let imageUrl;
    try {
      await import("@google/model-viewer");

      viewer = document.createElement("model-viewer");
      Object.assign(viewer.style, {
        position: "fixed",
        left: "-10000px",
        top: "0",
        width: "800px",
        height: "800px",
        background: "transparent",
        pointerEvents: "none",
      });
      viewer.setAttribute("camera-controls", "");
      viewer.setAttribute("shadow-intensity", "1");
      viewer.setAttribute("exposure", "1");
      viewer.setAttribute("environment-image", "neutral");
      viewer.setAttribute("camera-orbit", orbit);
      viewer.setAttribute("interaction-prompt", "none");
      viewer.setAttribute("alt", selected.novaskProductTitle || "3D furniture");

      const waitForLoad = new Promise((resolve, reject) => {
        let timeoutId;
        const cleanup = () => {
          if (timeoutId) window.clearTimeout(timeoutId);
          viewer.removeEventListener("load", onLoad);
          viewer.removeEventListener("error", onError);
        };
        const onLoad = () => { cleanup(); resolve(); };
        const onError = () => { cleanup(); reject(new Error("Could not load the original GLB model.")); };
        viewer.addEventListener("load", onLoad, { once: true });
        viewer.addEventListener("error", onError, { once: true });
        timeoutId = window.setTimeout(() => {
          cleanup();
          reject(new Error("The 3D model took too long to load."));
        }, 30000);
      });

      document.body.appendChild(viewer);
      viewer.setAttribute("src", modelUrl);
      await waitForLoad;

      // Give model-viewer a couple of frames to apply the camera angle.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      viewer.setAttribute("camera-orbit", orbit);
      if (typeof viewer.jumpCameraToGoal === "function") viewer.jumpCameraToGoal();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      let blob;
      if (typeof viewer.toBlob === "function") {
        blob = await viewer.toBlob({ mimeType: "image/png" });
      } else if (typeof viewer.toDataURL === "function") {
        const dataUrl = viewer.toDataURL("image/png");
        blob = await (await fetch(dataUrl)).blob();
      } else {
        throw new Error("This model-viewer version does not support image capture.");
      }
      if (!(blob instanceof Blob) || !blob.type.includes("png")) {
        throw new Error("Could not capture the selected 3D camera angle.");
      }

      const trimmedBlob = await trimTransparentPng(blob);
imageUrl = URL.createObjectURL(trimmedBlob);
retainedImageUrlsRef.current.add(imageUrl);

const replacement = await FabricImage.fromURL(imageUrl);
      if (!replacement.width || !replacement.height) throw new Error("The captured image is empty.");

      const center = selected.getCenterPoint();
      const oldScaledWidth = selected.getScaledWidth();
      const oldAngle = selected.angle || 0;
      const scale = oldScaledWidth / replacement.width;

      replacement.set({
        left: center.x,
        top: center.y,
        originX: "center",
        originY: "center",
        scaleX: scale,
        scaleY: scale,
        angle: oldAngle,
        cornerStyle: "circle",
        cornerColor: "#ffffff",
        cornerStrokeColor: "#242424",
        borderColor: "#242424",
        transparentCorners: false,
        padding: 3,
        objectCaching: false,
        lockUniScaling: true,
        hasRotatingPoint: true,
        novaskFurniture: true,
        novaskIs3DRender: true,
novaskProductId: selected.novaskProductId,
novaskProductTitle: selected.novaskProductTitle,
novaskVariantId: selected.novaskVariantId || "",
novaskAvailableForSale: selected.novaskAvailableForSale,
novaskModelUrl: modelUrl,
        novaskCameraOrbit: orbit,
        novaskWidthMeters: selected.novaskWidthMeters || 1,
      });

      canvas.remove(selected);
      canvas.add(replacement);
      canvas.bringObjectToFront(replacement);
      canvas.setActiveObject(replacement);
      replacement.setCoords();
      canvas.requestRenderAll();
      setSelectedObject(replacement);
      setSelectedWidth(Number(replacement.novaskWidthMeters).toFixed(1));
      updateFurnitureCount();
      showStatus(`${replacement.novaskProductTitle || "3D product"}: ${orbit.split(" ")[0]} view applied.`);
    } catch (error) {
      console.error("[NovaSK] Could not change the placed 3D view:", error);
      showStatus(error?.message || "Could not change the 3D product angle.", "error");
    } finally {
      viewer?.remove();
      // if (imageUrl) URL.revokeObjectURL(imageUrl);
      setBusy(false);
    }
  }, [showStatus, updateFurnitureCount]);

  const rotateSelected = useCallback((angle) => {

    const canvas = canvasRef.current;

    const object = canvas?.getActiveObject();

    if (!canvas || !object?.novaskFurniture) return;



    object.rotate(Number(angle));

    object.setCoords();

    canvas.requestRenderAll();

    setSelectedObject(object);

  }, []);



  const duplicateSelected = useCallback(() => {

    const canvas = canvasRef.current;

    const active = canvas?.getActiveObject();

    if (!canvas || !active?.novaskFurniture) return;



    active.clone().then((copy) => {

      copy.set({

        left: (active.left || 0) + 25,

        top: (active.top || 0) + 25,

      });

      copy.setCoords();

      canvas.add(copy);

      canvas.setActiveObject(copy);

      canvas.requestRenderAll();

      setSelectedObject(copy);

      updateFurnitureCount();

      showStatus("Furniture duplicated.");

    }).catch((error) => {

      console.error("[NovaSK] Duplicate failed:", error);

      showStatus("Could not duplicate this item.", "error");

    });

  }, [showStatus, updateFurnitureCount]);



  const deleteSelected = useCallback(() => {

    const canvas = canvasRef.current;

    const active = canvas?.getActiveObject();

    if (!canvas || !active?.novaskFurniture) return;



    canvas.remove(active);

    canvas.discardActiveObject();

    canvas.requestRenderAll();

    setSelectedObject(null);

    updateFurnitureCount();

    showStatus("Furniture removed.");

  }, [showStatus, updateFurnitureCount]);



  const applyWidth = useCallback((value) => {

    setSelectedWidth(value);



    const widthMeters = Number(value);

    const canvas = canvasRef.current;

    const object = canvas?.getActiveObject();



    if (

      !canvas ||

      !object?.novaskFurniture ||

      !Number.isFinite(widthMeters) ||

      widthMeters <= 0

    ) {

      return;

    }



    const oldWidth = object.getScaledWidth();

    if (!oldWidth) return;



    // This is an approximate visual scale, not a measured real-world AR scale.

    const desiredWidth = Math.min(

      canvas.getWidth() * (widthMeters / Math.max(1, Number(roomWidthMeters) || 5)),

      canvas.getWidth() * 0.85,

    );

    const factor = desiredWidth / oldWidth;



    object.set({

      scaleX: (object.scaleX || 1) * factor,

      scaleY: (object.scaleY || 1) * factor,

      novaskWidthMeters: widthMeters,

    });

    object.setCoords();

    canvas.requestRenderAll();

    setSelectedObject(object);

  }, [roomWidthMeters]);



  const downloadDesign = useCallback(() => {

    const canvas = canvasRef.current;

    if (!canvas) return;



    if (!roomImageRef.current) {

      showStatus("Upload a room image before downloading your design.", "error");

      return;

    }



    try {

      canvas.discardActiveObject();

      canvas.requestRenderAll();



      const dataUrl = canvas.toDataURL({

        format: "png",

        multiplier: 2,

        enableRetinaScaling: true,

      });



      const link = document.createElement("a");

      link.href = dataUrl;

      link.download = "novask-room-design.png";

      document.body.appendChild(link);

      link.click();

      link.remove();



      showStatus("Your room design has been downloaded.");

    } catch (error) {

      console.error("[NovaSK] Download failed:", error);

      showStatus(

        "Could not export the canvas. A cross-origin product image may be blocking export.",

        "error",

      );

    }

  }, [showStatus]);


  const saveDesign = useCallback(async () => {
  const canvas = canvasRef.current;

  if (!canvas || busy) return;

  setBusy(true);
  showStatus("Saving your room design…");

  try {
    const customProperties = [
      "novaskFurniture",
      "novaskIs3DRender",
      "novaskProductId",
      "novaskProductTitle",
      "novaskVariantId",
      "novaskAvailableForSale",
      "novaskModelUrl",
      "novaskCameraOrbit",
      "novaskWidthMeters",
    ];

    const furniture = [];

    for (const object of canvas
      .getObjects()
      .filter((item) => item.novaskFurniture)) {
      const savedObject = object.toObject(customProperties);
      const element = object.getElement();

      // Embed the image pixels so temporary blob URLs remain usable
      // after refreshing or reopening the designer.
      const imageCanvas = document.createElement("canvas");
      imageCanvas.width = element.naturalWidth || element.width;
      imageCanvas.height = element.naturalHeight || element.height;

      const context = imageCanvas.getContext("2d");

      if (!context || !imageCanvas.width || !imageCanvas.height) {
        throw new Error(
          `Could not prepare "${object.novaskProductTitle || "furniture"}" for saving.`
        );
      }

      context.drawImage(
        element,
        0,
        0,
        imageCanvas.width,
        imageCanvas.height
      );

      savedObject.src = imageCanvas.toDataURL("image/png");
      furniture.push(savedObject);
    }

    const design = {
      version: 1,
      savedAt: new Date().toISOString(),
      canvasWidth: canvas.getWidth(),
      canvasHeight: canvas.getHeight(),
      furniture,
    };

    await saveDesignToStorage(design);

    showStatus(
      `Design saved successfully (${furniture.length} furniture items).`
    );
  } catch (error) {
    console.error("[NovaSK] Save design failed:", error);

    showStatus(
      error?.name === "SecurityError"
        ? "Could not save a furniture image because the browser blocked image access. Check its cross-origin settings."
        : error?.message || "Could not save your room design.",
      "error"
    );
  } finally {
    setBusy(false);
  }
}, [busy, showStatus]);

const loadDesign = useCallback(async () => {
  const canvas = canvasRef.current;

  if (!canvas || busy) return;

  setBusy(true);
  showStatus("Loading your saved room design…");

  try {
    const design = await getSavedDesignFromStorage();

    if (!design || !Array.isArray(design.furniture)) {
      showStatus("No saved room design was found in this browser.", "error");
      return;
    }

    // Prepare every image before changing the current canvas.
    const restoredFurniture = [];

    for (const savedObject of design.furniture) {
      if (
        typeof savedObject.src !== "string" ||
        !savedObject.src.startsWith("data:image/")
      ) {
        throw new Error(
          "A saved furniture image is missing or invalid. Save the design again."
        );
      }

      const restoredObject = await FabricImage.fromObject(savedObject);
      restoredObject.setCoords();
      restoredFurniture.push(restoredObject);
    }

    // Keep the current room photo; replace only the furniture.
    canvas.getObjects()
      .filter((object) => object.novaskFurniture)
      .forEach((object) => canvas.remove(object));

    restoredFurniture.forEach((object) => {
      canvas.add(object);
      canvas.bringObjectToFront(object);
    });

    canvas.discardActiveObject();
    canvas.requestRenderAll();

    setSelectedObject(null);
    updateFurnitureCount();

if (historyTimerRef.current) {
  window.clearTimeout(historyTimerRef.current);
  historyTimerRef.current = null;
}

historyBusyRef.current = false;
historyRef.current = [];
historyIndexRef.current = -1;
captureFurnitureSnapshot();

    showStatus(
      `Design loaded successfully (${restoredFurniture.length} furniture items).`
    );
  } catch (error) {
    console.error("[NovaSK] Load design failed:", error);

    showStatus(
      error?.message || "Could not load your saved room design.",
      "error"
    );
  } finally {
    setBusy(false);
  }
}, [busy, showStatus, updateFurnitureCount]);


  const refreshSavedDesigns = useCallback(async () => {
    try { setSavedDesigns(await getAllSavedDesigns()); }
    catch (error) { console.error("[NovaSK] Could not list designs:", error); }
  }, []);

  const makeDesignSnapshot = useCallback(async (name = "Untitled Design", id = null, createdAt = null) => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error("The room editor is not ready.");
    const customProperties = ["novaskFurniture", "novaskIs3DRender", "novaskProductId", "novaskProductTitle", "novaskVariantId", "novaskAvailableForSale", "novaskModelUrl", "novaskCameraOrbit", "novaskWidthMeters"];
    const furniture = [];
    for (const object of canvas.getObjects().filter((item) => item.novaskFurniture)) {
      const savedObject = object.toObject(customProperties);
      const element = object.getElement();
      const imageCanvas = document.createElement("canvas");
      imageCanvas.width = element.naturalWidth || element.width;
      imageCanvas.height = element.naturalHeight || element.height;
      const context = imageCanvas.getContext("2d");
      if (!context || !imageCanvas.width || !imageCanvas.height) throw new Error(`Could not prepare ${object.novaskProductTitle || "furniture"} for saving.`);
      context.drawImage(element, 0, 0, imageCanvas.width, imageCanvas.height);
      savedObject.src = imageCanvas.toDataURL("image/png");
      furniture.push(savedObject);
    }
    const now = new Date().toISOString();
    return { version: 1, id, name, createdAt: createdAt || now, savedAt: now, canvasWidth: canvas.getWidth(), canvasHeight: canvas.getHeight(), roomWidthMeters: Number(roomWidthMeters) || 5, furniture };
  }, [roomWidthMeters]);

  const saveNamedDesign = useCallback(async (asNew = false) => {
    const name = designName.trim();
    if (!name) { showStatus("Enter a name for this design first.", "error"); return; }
    if (busy) return;
    setBusy(true);
    try {
      const id = !asNew && activeDesignId ? activeDesignId : (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
      const existing = !asNew && activeDesignId ? await getSavedDesignById(activeDesignId) : null;
      const design = await makeDesignSnapshot(name, id, existing?.createdAt);
      await saveNamedDesignToStorage(id, design);
      setActiveDesignId(id);
      await refreshSavedDesigns();
      showStatus(`Saved “${name}” (${design.furniture.length} furniture items).`);
    } catch (error) { console.error("[NovaSK] Named save failed:", error); showStatus(error?.message || "Could not save this design.", "error"); }
    finally { setBusy(false); }
  }, [activeDesignId, busy, designName, makeDesignSnapshot, refreshSavedDesigns, showStatus]);

  const loadNamedDesign = useCallback(async (id) => {
    const canvas = canvasRef.current;
    if (!canvas || busy) return;
    setBusy(true);
    try {
      const design = await getSavedDesignById(id);
      if (!design || !Array.isArray(design.furniture)) throw new Error("This saved design could not be found.");
      const restored = [];
      for (const savedObject of design.furniture) {
        if (typeof savedObject.src !== "string" || !savedObject.src.startsWith("data:image/")) throw new Error("A saved furniture image is invalid.");
        restored.push(await FabricImage.fromObject(savedObject));
      }
      canvas.getObjects().filter((object) => object.novaskFurniture).forEach((object) => canvas.remove(object));
      restored.forEach((object) => { canvas.add(object); canvas.bringObjectToFront(object); object.setCoords(); });
      canvas.discardActiveObject(); canvas.requestRenderAll();
      setActiveDesignId(id); setDesignName(design.name || "Untitled Design");
      if (Number(design.roomWidthMeters) > 0) setRoomWidthMeters(String(design.roomWidthMeters));
      setSelectedObject(null); updateFurnitureCount();
      if (historyTimerRef.current) window.clearTimeout(historyTimerRef.current);
      historyRef.current = []; historyIndexRef.current = -1; historyBusyRef.current = false; captureFurnitureSnapshot();
      setShowSavedDesigns(false);
      showStatus(`Loaded “${design.name || "Untitled Design"}”.`);
    } catch (error) { console.error("[NovaSK] Named load failed:", error); showStatus(error?.message || "Could not load this design.", "error"); }
    finally { setBusy(false); }
  }, [busy, captureFurnitureSnapshot, showStatus, updateFurnitureCount]);

  const renameSavedDesign = useCallback(async (id, currentName) => {
    const nextName = window.prompt("Enter a new design name:", currentName);
    if (!nextName?.trim()) return;
    try {
      const design = await getSavedDesignById(id);
      if (!design) throw new Error("Saved design not found.");
      design.name = nextName.trim().slice(0, 80); design.savedAt = new Date().toISOString();
      await saveNamedDesignToStorage(id, design);
      if (activeDesignId === id) setDesignName(design.name);
      await refreshSavedDesigns(); showStatus("Design renamed.");
    } catch (error) { showStatus(error?.message || "Could not rename design.", "error"); }
  }, [activeDesignId, refreshSavedDesigns, showStatus]);

  const deleteSavedDesign = useCallback(async (id, name) => {
    if (!window.confirm(`Delete “${name}”? This cannot be undone.`)) return;
    try {
      await deleteNamedDesignFromStorage(id);
      if (activeDesignId === id) { setActiveDesignId(null); setDesignName(""); }
      await refreshSavedDesigns(); showStatus(`Deleted “${name}”.`);
    } catch (error) { showStatus(error?.message || "Could not delete design.", "error"); }
  }, [activeDesignId, refreshSavedDesigns, showStatus]);

  const shareDesign = useCallback(async () => {
    try {
      const design = await makeDesignSnapshot(designName.trim() || "Shared NovaSK Design", activeDesignId);
      const json = JSON.stringify(design);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = `${(design.name || "novask-design").replace(/[^a-z0-9-_]+/gi, "-")}.json`;
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
      const encoded = btoa(unescape(encodeURIComponent(json)));
      if (encoded.length < 6000) {
        const shareUrl = `${window.location.origin}${window.location.pathname}#novask-design=${encoded}`;
        await navigator.clipboard?.writeText(shareUrl);
        showStatus("Design JSON downloaded. A compact share link was copied when clipboard access was available.");
      } else {
        showStatus("Design JSON downloaded. This design is too large for a reliable URL link; share the JSON file instead.");
      }
    } catch (error) { console.error("[NovaSK] Share export failed:", error); showStatus(error?.message || "Could not export design for sharing.", "error"); }
  }, [activeDesignId, designName, makeDesignSnapshot, showStatus]);

  useEffect(() => { void refreshSavedDesigns(); }, [refreshSavedDesigns]);

  // Restore the most recent auto-saved furniture layout when the editor opens.
  useEffect(() => {
    if (!canvasReady || autoRestoreAttemptedRef.current) return;
    autoRestoreAttemptedRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const design = await getSavedDesignFromStorage();
        if (cancelled || !design || !Array.isArray(design.furniture)) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const restored = [];
        for (const savedObject of design.furniture) {
          if (typeof savedObject.src !== "string" || !savedObject.src.startsWith("data:image/")) continue;
          restored.push(await FabricImage.fromObject(savedObject));
        }
        if (cancelled) return;
        canvas.getObjects().filter((object) => object.novaskFurniture).forEach((object) => canvas.remove(object));
        restored.forEach((object) => { canvas.add(object); canvas.bringObjectToFront(object); object.setCoords(); });
        canvas.requestRenderAll();
        updateFurnitureCount();
        if (design.roomWidthMeters > 0) setRoomWidthMeters(String(design.roomWidthMeters));
        historyRef.current = []; historyIndexRef.current = -1; captureFurnitureSnapshot();
        showStatus(`Auto-saved layout restored (${restored.length} items).`);
      } catch (error) { console.warn("[NovaSK] Auto-restore failed:", error); }
    })();
    return () => { cancelled = true; };
  }, [canvasReady, captureFurnitureSnapshot, showStatus, updateFurnitureCount]);

  // Import a compact shared design link when its encoded data is present in the URL hash.
  useEffect(() => {
    if (!canvasReady || !window.location.hash.startsWith("#novask-design=")) return;
    let cancelled = false;
    (async () => {
      try {
        const encoded = window.location.hash.slice("#novask-design=".length);
        const design = JSON.parse(decodeURIComponent(escape(atob(encoded))));
        if (!Array.isArray(design.furniture)) throw new Error("The shared design link is invalid.");
        const restored = [];
        for (const savedObject of design.furniture) {
          if (typeof savedObject.src !== "string" || !savedObject.src.startsWith("data:image/")) throw new Error("A furniture image in the shared link is invalid.");
          restored.push(await FabricImage.fromObject(savedObject));
        }
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.getObjects().filter((object) => object.novaskFurniture).forEach((object) => canvas.remove(object));
        restored.forEach((object) => { canvas.add(object); canvas.bringObjectToFront(object); object.setCoords(); });
        canvas.requestRenderAll(); updateFurnitureCount();
        if (design.roomWidthMeters > 0) setRoomWidthMeters(String(design.roomWidthMeters));
        historyRef.current = []; historyIndexRef.current = -1; captureFurnitureSnapshot();
        window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
        showStatus(`Shared design loaded (${restored.length} items). Upload the matching room photo if needed.`);
      } catch (error) { console.error("[NovaSK] Shared design import failed:", error); showStatus(error?.message || "Could not load shared design.", "error"); }
    })();
    return () => { cancelled = true; };
  }, [canvasReady, captureFurnitureSnapshot, showStatus, updateFurnitureCount]);

  // Auto-save the current layout after edits. Named designs are not overwritten;
  // this backup uses the separate current-design key for recovery on this browser.
  useEffect(() => {
    if (!canvasReady || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const scheduleAutoSave = () => {
      if (historyBusyRef.current) return;
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = window.setTimeout(async () => {
        try { const design = await makeDesignSnapshot("Auto-saved design"); await saveDesignToStorage(design); }
        catch (error) { console.warn("[NovaSK] Auto-save failed:", error); }
      }, 900);
    };
    canvas.on("object:added", scheduleAutoSave);
    canvas.on("object:removed", scheduleAutoSave);
    canvas.on("object:modified", scheduleAutoSave);
    return () => {
      canvas.off("object:added", scheduleAutoSave);
      canvas.off("object:removed", scheduleAutoSave);
      canvas.off("object:modified", scheduleAutoSave);
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, [canvasReady, makeDesignSnapshot]);

  const clearFurniture = useCallback(() => {

    const canvas = canvasRef.current;

    if (!canvas) return;



    const furniture = canvas.getObjects().filter((object) => object.novaskFurniture);

    furniture.forEach((object) => canvas.remove(object));

    canvas.discardActiveObject();

    canvas.requestRenderAll();



    setSelectedObject(null);

    setFurnitureCount(0);

    showStatus("Furniture cleared from the room.");

  }, [showStatus]);


  const removeRoom = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const roomImage = roomImageRef.current;
    if (roomImage) canvas.remove(roomImage);
    roomImageRef.current = null;

    if (roomUrlRef.current) {
      URL.revokeObjectURL(roomUrlRef.current);
      roomUrlRef.current = null;
    }

    canvas.discardActiveObject();
    canvas.requestRenderAll();
    setRoomLoaded(false);
    setSelectedObject(null);

    try {
      await deleteSavedRoomImage();
      showStatus("Room photo removed. Furniture remains on the canvas.");
    } catch (error) {
      console.warn("[NovaSK] Could not remove saved room image:", error);
      showStatus("Room photo removed for this session, but saved browser copy could not be deleted.", "error");
    }
  }, [showStatus]);

  const addProductToCart = useCallback(async (product) => {
    const rawVariantId =
      product?.variantId ||
      product?.variant_id ||
      product?.firstVariantId ||
      product?.variants?.[0]?.id ||
      product?.variants?.edges?.[0]?.node?.id;

    const variantId = rawVariantId ? String(rawVariantId).split("/").pop() : "";
    if (!variantId || !/^\d+$/.test(variantId)) {
      showStatus(`Cannot add ${product?.title || "this product"} to cart: the product data does not include a Shopify variant ID.`, "error");
      return;
    }

    try {
      setBusy(true);
      const response = await fetch(`${window.Shopify?.routes?.root || "/"}cart/add.js`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ items: [{ id: Number(variantId), quantity: 1 }] }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.description || result.message || "Shopify could not add this item to the cart.");
      }
      showStatus(`${product.title} added to your Shopify cart.`);
      window.dispatchEvent(new CustomEvent("cart:refresh"));
    } catch (error) {
      console.error("[NovaSK] Add to cart failed:", error);
      showStatus(error?.message || "Could not add this product to cart.", "error");
    } finally {
      setBusy(false);
    }
  }, [showStatus]);


const addRoomFurnitureToCart = useCallback(async () => {
  const canvas = canvasRef.current;

  if (!canvas || cartBusy) return;

  const furniture = canvas
    .getObjects()
    .filter((object) => object.novaskFurniture);

  if (furniture.length === 0) {
    showStatus("Please add furniture to your room first.", "error");
    return;
  }

  const quantities = new Map();

  for (const object of furniture) {
    const variantId = String(object.novaskVariantId || "").trim();
    const title = object.novaskProductTitle || "Furniture item";

    if (!variantId || !/^\d+$/.test(variantId)) {
      showStatus(
        `Shopify variant ID is missing for ${title}. Check your product loader.`,
        "error"
      );
      return;
    }

    if (object.novaskAvailableForSale === false) {
      showStatus(`${title} is currently unavailable for sale.`, "error");
      return;
    }

    quantities.set(
      variantId,
      (quantities.get(variantId) || 0) + 1
    );
  }

  setCartBusy(true);

  try {
    const response = await fetch(`${window.Shopify?.routes?.root || "/"}cart/add.js`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        items: Array.from(quantities, ([id, quantity]) => ({
          id: Number(id),
          quantity,
        })),
      }),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.description ||
          result.message ||
          "Shopify could not add the furniture to your cart."
      );
    }

    showStatus("All room furniture has been added to your cart.");
    window.location.assign(`${window.Shopify?.routes?.root || "/"}cart`);
  } catch (error) {
    console.error("[NovaSK] Add room to cart failed:", error);
    showStatus(
      error.message || "Could not add room furniture to the cart.",
      "error"
    );
  } finally {
    setCartBusy(false);
  }
}, [cartBusy, showStatus]);

  
  const handleFileChange = (event) => {

    const file = event.target.files?.[0];

    if (file) uploadRoom(file);

    event.target.value = "";

  };



  return (

    <div className={`ns-root${busy ? " ns-loading" : ""}`}>

      <style>{styles}</style>



      <header className="ns-header">

        <div className="ns-brand">

          <div className="ns-logo">N</div>

          <div>

            <div className="ns-heading">NovaSK Room Designer</div>

            <div className="ns-subheading">Visualise furniture in your space</div>

          </div>

        </div>



        <div className="ns-header-actions">

          <button

            type="button"

            className="ns-btn"

            onClick={() => fileInputRef.current?.click()}

          >

            ↑ Upload Room

          </button>
          <button
  type="button"
  className="ns-btn"
  onClick={saveDesign}
  disabled={busy}
  title="Save the current furniture layout in this browser"
>
  Save Design
</button>

<button
  type="button"
  className="ns-btn"
  onClick={loadDesign}
  disabled={busy}
  title="Load the previously saved furniture layout"
>
  Load Design
</button>
          <button type="button" className="ns-btn" onClick={() => { setShowSavedDesigns((v) => !v); void refreshSavedDesigns(); }} disabled={busy}>My Designs ({savedDesigns.length})</button>
          <button type="button" className="ns-btn" onClick={shareDesign} disabled={busy}>Share / Export</button>
          <button
            type="button"
            className="ns-btn"
            onClick={removeRoom}
            disabled={!roomLoaded}
            title="Remove the room background photo"
          >
            Remove room
          </button>

          <button

            type="button"

            className="ns-btn ns-btn-primary"

            onClick={downloadDesign}

            disabled={!roomLoaded}

          >

            ↓ Download

          </button>

        </div>

      </header>



      <input

        ref={fileInputRef}

        className="ns-file-input"

        type="file"

        accept="image/jpeg,image/png,image/webp"

        onChange={handleFileChange}

      />



      {showSavedDesigns && (
        <section className="ns-design-panel" aria-label="Saved room designs">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <strong>My Saved Designs</strong>
            <button type="button" className="ns-btn" onClick={() => setShowSavedDesigns(false)}>Close</button>
          </div>
          <label style={{ display: "block", marginTop: 12, marginBottom: 5 }} htmlFor="ns-design-name">Design name</label>
          <input id="ns-design-name" className="ns-design-input" value={designName} maxLength={80} onChange={(event) => setDesignName(event.target.value)} placeholder="e.g. Living room - modern" />
          <div className="ns-design-row-actions" style={{ marginTop: 8 }}>
            <button type="button" className="ns-btn ns-btn-primary" disabled={busy || !designName.trim()} onClick={() => void saveNamedDesign(false)}>{activeDesignId ? "Update Design" : "Save Design"}</button>
            <button type="button" className="ns-btn" disabled={busy || !designName.trim()} onClick={() => void saveNamedDesign(true)}>Save as New</button>
            <button type="button" className="ns-btn" onClick={() => { setActiveDesignId(null); setDesignName(""); }}>New</button>
          </div>
          {savedDesigns.length === 0 ? <p style={{ color: "#777", lineHeight: 1.5 }}>No named designs yet. Enter a name and choose Save Design or Save as New.</p> : savedDesigns.map((design) => (
            <div className="ns-design-row" key={design.id}>
              <strong>{design.name}</strong>
              <span style={{ color: "#777", fontSize: 12 }}>{design.furnitureCount} item(s) · {design.savedAt ? new Date(design.savedAt).toLocaleString() : "Date unavailable"}</span>
              <div className="ns-design-row-actions">
                <button type="button" className="ns-btn ns-btn-primary" disabled={busy} onClick={() => void loadNamedDesign(design.id)}>Load</button>
                <button type="button" className="ns-btn" onClick={() => void renameSavedDesign(design.id, design.name)}>Rename</button>
                <button type="button" className="ns-btn" onClick={() => void deleteSavedDesign(design.id, design.name)}>Delete</button>
              </div>
            </div>
          ))}
          <p style={{ fontSize: 11, color: "#777", lineHeight: 1.5 }}>Saved designs and auto-save are stored in this browser. For reliable cross-device sharing, add a server-side share endpoint; large designs are exported as JSON instead of being placed in a URL.</p>
        </section>
      )}

      <div className="ns-workspace">

        <aside className="ns-sidebar">

          <nav className="ns-tabs" aria-label="Product tools">

            <button

              type="button"

              className={`ns-tab${activeTab === "Furniture" ? " active" : ""}`}

              onClick={() => setActiveTab("Furniture")}

            >

              Furniture

            </button>

            <button

              type="button"

              className={`ns-tab${activeTab === "Art" ? " active" : ""}`}

              onClick={() => setActiveTab("Art")}

            >

              Art

            </button>

            <button

              type="button"

              className={`ns-tab${activeTab === "3D Viewer" ? " active" : ""}`}

              onClick={() => setActiveTab("3D Viewer")}

            >

              ◈ 3D Viewer

            </button>

          </nav>



          {status && (

            <div

              className={`ns-status ${

                statusType === "error" ? "ns-status-error" : "ns-status-info"

              }`}

              role={statusType === "error" ? "alert" : "status"}

            >

              {status}

            </div>

          )}



          {activeTab === "3D Viewer" ? (

            <div className="ns-viewer-panel">

              <Product3DViewer products={products} onPlaceInRoom={place3DModelInRoom} onStatus={(message) => showStatus(message)} />

            </div>

          ) : activeTab === "Art" ? (

            <div className="ns-empty">

              <div className="ns-panel-title">Art collection</div>

              <p>

                Connect an art collection to show art products here. Your

                Furniture and 3D Viewer tabs are available separately.

              </p>

            </div>

          ) : (

            <div className="ns-sidebar-content">

              <div className="ns-panel-top">

                <div className="ns-panel-title">Shop furniture</div>

                <div className="ns-panel-description">

                  Select a product to add it to your room. Drag it into place

                  and use its controls to resize or rotate it.

                </div>



                <input

                  className="ns-search"

                  type="search"

                  placeholder="Search furniture…"

                  value={search}

                  onChange={(event) => setSearch(event.target.value)}

                  aria-label="Search furniture"

                />

              </div>



              {filteredProducts.length === 0 ? (

                <div className="ns-empty">

                  {products.length

                    ? "No products match your search."

                    : "No Shopify products loaded. Check the app proxy route and product loader."}

                </div>

              ) : (

                <div className="ns-product-grid">

                  {filteredProducts.map((product) => (
                    <div
                      key={product.id || product.handle}
                      className="ns-product-card"
                    >
                      <button
                        type="button"
                        onClick={() => addFurniture(product)}
                        disabled={busy || !canvasReady}
                        title={`Add ${product.title} to your room`}
                        style={{ display: "block", width: "100%", padding: 0, border: 0, background: "transparent", color: "inherit", textAlign: "left", cursor: "pointer", font: "inherit" }}
                      >
                        <img
                          className="ns-product-image"
                          src={product.imageUrl}
                          alt={product.imageAlt || product.title}
                          loading="lazy"
                          crossOrigin="anonymous"
                        />
                        <div className="ns-product-name">{product.title}</div>
                        {product.price && <div className="ns-product-price">{product.price}</div>}
                        <div className="ns-add-hint">＋ Add to room</div>
                      </button>
                      <div className="ns-product-actions">
                        <button
                          type="button"
                          className="ns-product-action ns-product-action-primary"
                          onClick={() => addProductToCart(product)}
                          disabled={busy}
                          title={`Add ${product.title} to cart`}
                        >
                          Add to cart
                        </button>
                      </div>
                    </div>
                  ))}

                </div>

              )}

            </div>

          )}

        </aside>



        <main className="ns-canvas-area">

          <div className="ns-canvas-toolbar">

            <span className="ns-toolbar-label">
              {selectedObject ? "Selected furniture" : "Room editor"}
            </span>
            <div className="ns-dimension-controls">
              <label className="ns-toolbar-label" htmlFor="ns-room-width">Room width (m)</label>
              <input id="ns-room-width" className="ns-width-input" type="number" min="1" max="30" step="0.5" value={roomWidthMeters} onChange={(event) => setRoomWidthMeters(event.target.value)} aria-label="Room width in metres" />
            </div>



            {selectedObject && (

              <>

                <label htmlFor="ns-width" className="ns-toolbar-label">

                  Width (m)

                </label>

                <input

                  id="ns-width"

                  className="ns-width-input"

                  type="number"

                  min="0.1"

                  max="10"

                  step="0.1"

                  value={selectedWidth}

                  onChange={(event) => applyWidth(event.target.value)}

                />

                {selectedObject.novaskIs3DRender && (
                  <div
                    style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 5 }}
                    aria-label="Change selected 3D product angle"
                  >
                    <span className="ns-toolbar-label">3D view</span>
                    {ROOM_3D_ANGLES.map((angle) => (
                      <button
                        key={angle.label}
                        type="button"
                        className="ns-btn"
                        disabled={busy}
                        onClick={() => changeSelected3DAngle(angle.orbit)}
                        title={`Render ${angle.label.toLowerCase()} view`}
                      >
                        {angle.label}
                      </button>
                    ))}
                  </div>
                )}



                <button

                  type="button"

                  className="ns-btn"

                  onClick={() => rotateSelected((selectedObject.angle || 0) - 15)}

                  title="Rotate left 15 degrees"

                >

                  ↶ 15°

                </button>

                <button

                  type="button"

                  className="ns-btn"

                  onClick={() => rotateSelected((selectedObject.angle || 0) + 15)}

                  title="Rotate right 15 degrees"

                >

                  ↷ 15°

                </button>

                <button

                  type="button"

                  className="ns-btn"

                  onClick={duplicateSelected}

                >

                  Duplicate

                </button>

                <button

                  type="button"

                  className="ns-btn"

                  onClick={deleteSelected}

                >

                  Delete

                </button>

              </>

            )}



            <div style={{ flex: 1 }} />

<button
  type="button"
  className="ns-btn"
  onClick={undoFurniture}
  disabled={!canUndo || busy || cartBusy}
  title="Undo the last furniture edit"
  aria-label="Undo"
>
  ↶ Undo
</button>

<button
  type="button"
  className="ns-btn"
  onClick={redoFurniture}
  disabled={!canRedo || busy || cartBusy}
  title="Redo the last undone furniture edit"
  aria-label="Redo"
>
  ↷ Redo
</button>

            <button

              type="button"

              className="ns-btn"

              onClick={clearFurniture}

              disabled={furnitureCount === 0}

            >

              Clear furniture

            </button>

            
<button
  type="button"
  className="ns-btn ns-btn-primary"
  onClick={addRoomFurnitureToCart}
  disabled={cartBusy || busy || furnitureCount === 0}
>
  {cartBusy
    ? "Adding to Cart..."
    : `Add Room to Cart (${furnitureCount})`}
</button>


          </div>



          <div className="ns-canvas-wrap">

            {/* Keep React's placeholder outside the Fabric-managed canvas host.
                Fabric wraps the canvas element in its own DOM nodes; conditional
                React children inside that host can cause insertBefore errors. */}
            {!roomLoaded && (
              <div className="ns-room-placeholder">
                <div className="ns-placeholder-icon">⌂</div>
                <div className="ns-placeholder-title">Start with your room</div>
                <div className="ns-placeholder-copy">
                  Upload a photo of your room, then add furniture from your
                  Shopify products and arrange it on the canvas.
                </div>
                <button
                  type="button"
                  className="ns-btn ns-btn-primary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Upload room image
                </button>
                <div className="ns-panel-description">
                  JPG, PNG or WEBP · Maximum 10 MB
                </div>
              </div>
            )}

            <div className={`ns-canvas-frame${roomLoaded ? " ns-has-room" : ""}`} ref={canvasHostRef}>
              <canvas
                ref={canvasElementRef}
                style={{
                  display: "block",
                  maxWidth: "100%",
                  maxHeight: "100%",
                }}
              />
            </div>

          </div>



          <footer className="ns-footer">

            <span>

              {roomLoaded ? "Room loaded" : "No room image uploaded"}

              {" · "}

              {furnitureCount} {furnitureCount === 1 ? "item" : "items"}

            </span>

            <span>Drag to move · Use corner handles to resize · Rotate with controls</span>

          </footer>

        </main>

      </div>

    </div>

  );

}
