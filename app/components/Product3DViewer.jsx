import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const viewerStyles = `
.ns3d-root { color:#242424; font:13px/1.45 Inter,Arial,sans-serif; }
.ns3d-intro { padding:14px 14px 4px; color:#777; line-height:1.55; }
.ns3d-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; padding:10px 12px 18px; }
.ns3d-card { min-width:0; padding:8px; border:1px solid #e7e4e0; border-radius:10px; background:#fff; color:#252525; text-align:left; cursor:pointer; font:inherit; }
.ns3d-card:hover { border-color:#999; }
.ns3d-card img { display:block; width:100%; aspect-ratio:1/1; object-fit:contain; border-radius:7px; background:#f7f6f4; }
.ns3d-card-title { margin-top:7px; font-weight:650; font-size:12px; line-height:1.35; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; min-height:32px; }
.ns3d-card-action { color:#555; font-size:11px; margin-top:5px; }
.ns3d-empty { padding:28px 18px; text-align:center; color:#777; line-height:1.6; }
.ns3d-overlay { position:fixed; inset:0; z-index:2147483646; display:flex; align-items:center; justify-content:center; padding:18px; background:rgba(20,20,20,.58); }
.ns3d-modal { display:flex; flex-direction:column; width:min(900px,96vw); max-height:92vh; overflow:hidden; border-radius:16px; background:#fff; box-shadow:0 18px 70px #0005; color:#252525; }
.ns3d-modal-head { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:14px 16px; border-bottom:1px solid #eee; }
.ns3d-modal-title { font-size:15px; font-weight:750; }
.ns3d-modal-subtitle { font-size:12px; color:#777; margin-top:3px; }
.ns3d-close { flex:none; width:36px; height:36px; border:1px solid #ddd; border-radius:9px; background:#fff; cursor:pointer; font-size:21px; line-height:1; }
.ns3d-stage { min-height:280px; height:min(55vh,520px); position:relative; background:transparent; }
.ns3d-stage model-viewer { display:block; width:100%; height:100%; background:transparent; --poster-color:transparent; }
.ns3d-stage-loading { position:absolute; inset:0; display:grid; place-items:center; color:#777; pointer-events:none; }
.ns3d-controls { display:flex; align-items:center; flex-wrap:wrap; gap:8px; padding:12px 16px; border-top:1px solid #eee; }
.ns3d-control-btn { border:1px solid #dedbd7; background:#fff; color:#292929; padding:9px 11px; border-radius:9px; cursor:pointer; font:inherit; font-weight:600; }
.ns3d-control-btn:disabled { opacity:.45; cursor:not-allowed; }
.ns3d-control-primary { background:#252525; color:#fff; border-color:#252525; }
.ns3d-help { color:#777; font-size:11px; flex:1; min-width:150px; }

.ns3d-ar-button { position:absolute; left:50%; bottom:16px; transform:translateX(-50%); z-index:2; border:0; border-radius:999px; padding:13px 20px; background:#252525; color:#fff; font:inherit; font-weight:700; white-space:nowrap; cursor:pointer; box-shadow:0 4px 16px #0002; }
.ns3d-ar-button:hover { background:#444; }
.ns3d-ar-button:focus-visible { outline:3px solid #888; outline-offset:3px; }
.ns3d-stage model-viewer::part(default-ar-button) { display:none; }
@media(max-width:600px) { .ns3d-ar-button { bottom:12px; max-width:calc(100% - 24px); padding:12px 16px; } }

@media(max-width:600px) { .ns3d-overlay { padding:8px; } .ns3d-modal { width:100%; max-height:95vh; } .ns3d-stage { height:48vh; min-height:240px; } .ns3d-controls { padding:10px; } .ns3d-control-btn { padding:8px; font-size:12px; } }
`;

export default function Product3DViewer({ products = [], onPlaceInRoom, onStatus }) {
  const [moduleReady, setModuleReady] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [cameraOrbit, setCameraOrbit] = useState("0deg 75deg auto");
  const [modelLoaded, setModelLoaded] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");
  const modelViewerRef = useRef(null);

  useEffect(() => {
    let active = true;
    import("@google/model-viewer")
      .then(() => { if (active) setModuleReady(true); })
      .catch((loadError) => {
        console.error("[NovaSK] Could not load model-viewer:", loadError);
        if (active) setError("The 3D viewer library could not load. Check that @google/model-viewer is installed.");
      });
    return () => { active = false; };
  }, []);

  const modelProducts = useMemo(
    () => products.filter((product) => typeof product.modelUrl === "string" && product.modelUrl.trim()),
    [products],
  );

  useEffect(() => {
    if (!selectedProduct || !moduleReady) return;
    setModelLoaded(false);
    setError("");
    const element = modelViewerRef.current;
    if (!element) return;

    const handleLoad = () => {
      setModelLoaded(true);
      setError("");
    };
    const handleError = (event) => {
      console.error("[NovaSK] 3D model failed to load:", event);
      setModelLoaded(false);
      setError("This 3D model could not be loaded. Check that its GLB URL is accessible and the file is valid.");
    };
    element.addEventListener("load", handleLoad);
    element.addEventListener("error", handleError);
    // The element may have finished loading before listeners were attached.
    if (element.loaded) setModelLoaded(true);
    return () => {
      element.removeEventListener("load", handleLoad);
      element.removeEventListener("error", handleError);
    };
  }, [selectedProduct, moduleReady]);

  const openProduct = useCallback((product) => {
    setSelectedProduct(product);
    setCameraOrbit("0deg 75deg auto");
    setModelLoaded(false);
    setError("");
  }, []);

  const closeViewer = useCallback(() => {
    setSelectedProduct(null);
    setModelLoaded(false);
    setPlacing(false);
    setError("");
  }, []);

  const placeInRoom = useCallback(async () => {
    if (!selectedProduct || !modelViewerRef.current || !modelLoaded || placing) return;
    if (typeof onPlaceInRoom !== "function") {
      setError("Room placement is not connected. Update RoomCanvas.jsx to pass onPlaceInRoom.");
      return;
    }

    setPlacing(true);
    setError("");
    try {
      // Let the latest camera orbit finish rendering before taking the transparent PNG.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const viewer = modelViewerRef.current;
      let blob;
      if (typeof viewer.toBlob === "function") {
        blob = await viewer.toBlob({ mimeType: "image/png" });
      } else if (typeof viewer.toDataURL === "function") {
        const dataUrl = viewer.toDataURL("image/png");
        const response = await fetch(dataUrl);
        blob = await response.blob();
      } else {
        throw new Error("This browser's 3D viewer does not support image capture.");
      }
      if (!blob || !blob.type.includes("png")) {
        throw new Error("The 3D model screenshot could not be captured.");
      }

      const placed = await onPlaceInRoom({
        blob,
        product: selectedProduct,
        cameraOrbit,
      });
      if (placed !== false) {
        onStatus?.(`${selectedProduct.title} 3D render added to the room. Drag, resize, and rotate it on the canvas.`);
        closeViewer();
      }
    } catch (captureError) {
      console.error("[NovaSK] Could not place 3D render in room:", captureError);
      setError(captureError?.message || "Could not capture this 3D model. Try another camera angle or model.");
    } finally {
      setPlacing(false);
    }
  }, [selectedProduct, modelLoaded, placing, onPlaceInRoom, onStatus, cameraOrbit, closeViewer]);

  return (
    <div className="ns3d-root">
      <style>{viewerStyles}</style>
      <div className="ns3d-intro">
        Select a product with a 3D model. Rotate it, use <strong>View in Your Room (AR)</strong> on a compatible mobile device to place the full 3D model in your real space, or choose <strong>Place in Room</strong> to add a rendered image to the 2D canvas.
      </div>

      {error && !selectedProduct && <div className="ns-empty" role="alert">{error}</div>}

      {!error && modelProducts.length === 0 ? (
        <div className="ns3d-empty">
          <div style={{ fontSize: 30, marginBottom: 12 }}>◇</div>
          <strong>No 3D models found yet</strong>
          <p>Upload a GLB 3D model to a Shopify product in Shopify Admin → Products → select a product → Media.</p>
          <p>Products without a 3D model will continue to work in the 2D room editor.</p>
        </div>
      ) : (
        <div className="ns3d-grid">
          {modelProducts.map((product) => (
            <button
              type="button"
              className="ns3d-card"
              key={product.id || product.handle}
              onClick={() => openProduct(product)}
            >
              {product.imageUrl ? <img src={product.imageUrl} alt={product.imageAlt || product.title} loading="lazy" /> : <div style={{ aspectRatio: "1 / 1", background: "#f7f6f4", borderRadius: 7 }} />}
              <div className="ns3d-card-title">{product.title}</div>
              <div className="ns3d-card-action">Open 3D model ↗</div>
            </button>
          ))}
        </div>
      )}

      {selectedProduct && typeof document !== "undefined" && createPortal(
        <div className="ns3d-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeViewer(); }}>
          <section className="ns3d-modal" role="dialog" aria-modal="true" aria-label={`3D viewer for ${selectedProduct.title}`}>
            <header className="ns3d-modal-head">
              <div>
                <div className="ns3d-modal-title">{selectedProduct.title}</div>
                <div className="ns3d-modal-subtitle">Preview in 3D, launch AR on a compatible phone, or add a render to your 2D design.</div>
              </div>
              <button type="button" className="ns3d-close" onClick={closeViewer} aria-label="Close 3D viewer">×</button>
            </header>

            <div className="ns3d-stage">
              {moduleReady ? (
                <model-viewer
                  ref={modelViewerRef}
                  src={selectedProduct.modelUrl}
                  alt={`3D model of ${selectedProduct.title}`}
                  camera-controls
                  touch-action="pan-y"
                  shadow-intensity="1"
                  exposure="1"
                  environment-image="neutral"
                  camera-orbit={cameraOrbit}
                  min-camera-orbit="auto 0deg auto"
                  max-camera-orbit="auto 180deg auto"
                  interaction-prompt="auto"
                  ar
                  ar-modes="webxr scene-viewer quick-look"
                  ar-scale="fixed"
                  ar-placement="floor"
                  ios-src={selectedProduct.usdzUrl || undefined}
                  style={{ background: "transparent", width: "100%", height: "100%", display: "block" }}
                >
                  <button
                    slot="ar-button"
                    type="button"
                    className="ns3d-ar-button"
                    aria-label={`View ${selectedProduct.title} in your room using augmented reality`}
                  >
                    View in Your Room (AR)
                  </button>
                </model-viewer>
              ) : (
                <div className="ns3d-stage-loading">Loading 3D viewer…</div>
              )}
              {!modelLoaded && !error && <div className="ns3d-stage-loading">Loading 3D model…</div>}
            </div>

            {error && <div className="ns-status ns-status-error" role="alert" style={{ margin: "10px 16px 0" }}>{error}</div>}

            <div className="ns3d-controls">
              <button type="button" className="ns3d-control-btn" disabled={!modelLoaded || placing} onClick={() => setCameraOrbit("0deg 75deg auto")}>Front</button>
              <button type="button" className="ns3d-control-btn" disabled={!modelLoaded || placing} onClick={() => setCameraOrbit("90deg 75deg auto")}>Side</button>
              <button type="button" className="ns3d-control-btn" disabled={!modelLoaded || placing} onClick={() => setCameraOrbit("180deg 75deg auto")}>Back</button>
              <button type="button" className="ns3d-control-btn" disabled={!modelLoaded || placing} onClick={() => setCameraOrbit("-90deg 75deg auto")}>Other side</button>
              <span className="ns3d-help">Transparent PNG · current model angle</span>
              <button type="button" className="ns3d-control-btn ns3d-control-primary" disabled={!modelLoaded || placing} onClick={placeInRoom}>
                {placing ? "Preparing…" : "Place in Room"}
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </div>
  );
}
