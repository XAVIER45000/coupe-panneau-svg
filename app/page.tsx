"use client";

import { useMemo, useState } from "react";

type Piece = {
  id: number;
  raw: number;
  finalDepth: number;
  start?: number;
  end?: number;
};

type Panel = {
  id: number;
  used: number;
  remaining: number;
  pieces: Piece[];
};

const PREVIEW_SCALE = 0.2;

function parseDepths(text: string): number[] {
  return text
    .split(/[\n,; ]+/)
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => Number(v.replace(",", ".")))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function buildPanels(
  depths: number[],
  margin: number,
  panelWidth: number,
  panelLength: number,
  optimize: boolean,
  minReusableOffcut: number
): { pieces: Piece[]; panels: Panel[] } {
  const pieces: Piece[] = depths.map((raw, index) => ({
    id: index + 1,
    raw,
    finalDepth: raw + margin,
  }));

  const sourcePieces = optimize
    ? [...pieces].sort((a, b) => b.finalDepth - a.finalDepth)
    : [...pieces];

  const panels: Panel[] = [];

  for (const piece of sourcePieces) {
    if (piece.finalDepth > panelLength) {
      const newPanel: Panel = {
        id: panels.length + 1,
        used: piece.finalDepth,
        remaining: 0,
        pieces: [
          {
            ...piece,
            start: 0,
            end: piece.finalDepth,
          },
        ],
      };
      panels.push(newPanel);
      continue;
    }

    let bestPanelIndex = -1;
    let bestScore = Infinity;

    for (let i = 0; i < panels.length; i++) {
      const panel = panels[i];
      const remainingAfterFit = panel.remaining - piece.finalDepth;

      if (remainingAfterFit < 0) continue;

      const isAllowed =
        remainingAfterFit === 0 || remainingAfterFit >= minReusableOffcut;

      if (!isAllowed) continue;

      if (remainingAfterFit < bestScore) {
        bestScore = remainingAfterFit;
        bestPanelIndex = i;
      }
    }

    if (bestPanelIndex === -1) {
      const newPanel: Panel = {
        id: panels.length + 1,
        used: piece.finalDepth,
        remaining: panelLength - piece.finalDepth,
        pieces: [
          {
            ...piece,
            start: 0,
            end: piece.finalDepth,
          },
        ],
      };
      panels.push(newPanel);
    } else {
      const panel = panels[bestPanelIndex];
      panel.pieces.push({
        ...piece,
        start: panel.used,
        end: panel.used + piece.finalDepth,
      });
      panel.used += piece.finalDepth;
      panel.remaining = panelLength - panel.used;
    }
  }

  panels.forEach((panel, index) => {
    panel.id = index + 1;
  });

  return { pieces, panels };
}

function buildSvg(panel: Panel, panelWidth: number, panelLength: number): string {
  const cutLines = panel.pieces
    .map((piece) => {
      const y = piece.start ?? 0;
      return `<line x1="0" y1="${y}" x2="${panelWidth}" y2="${y}" stroke="black" stroke-width="1" />`;
    })
    .join("\n");

  const lastCut =
    panel.used > 0
      ? `<line x1="0" y1="${panel.used}" x2="${panelWidth}" y2="${panel.used}" stroke="black" stroke-width="1" />`
      : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     width="${panelWidth}mm"
     height="${panelLength}mm"
     viewBox="0 0 ${panelWidth} ${panelLength}">
  <rect x="0" y="0" width="${panelWidth}" height="${panelLength}" fill="white" stroke="black" stroke-width="1" />
  ${cutLines}
  ${lastCut}
</svg>`;
}

function downloadSvg(filename: string, content: string) {
  const blob = new Blob([content], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportAllSvgs(
  panels: Panel[],
  panelWidth: number,
  panelLength: number,
  projectName: string
) {
  panels.forEach((panel) => {
    downloadSvg(
      `${projectName || "chantier"}-panneau-${panel.id}.svg`,
      buildSvg(panel, panelWidth, panelLength)
    );
  });
}

export default function Page() {
  const [depthText, setDepthText] = useState("500\n350\n600\n800\n300");
  const [panelWidth, setPanelWidth] = useState(1310);
  const [panelLength, setPanelLength] = useState(2040);
  const [margin, setMargin] = useState(50);
  const [projectName, setProjectName] = useState("chantier");
  const [optimize, setOptimize] = useState(true);
  const [minReusableOffcut, setMinReusableOffcut] = useState(300);

  const depths = useMemo(() => parseDepths(depthText), [depthText]);

  const { pieces, panels } = useMemo(
    () =>
      buildPanels(
        depths,
        margin,
        panelWidth,
        panelLength,
        optimize,
        minReusableOffcut
      ),
    [depths, margin, panelWidth, panelLength, optimize, minReusableOffcut]
  );

  const totalRemaining = panels.reduce((sum, panel) => sum + panel.remaining, 0);
  const reusableRemaining = panels.reduce(
    (sum, panel) => sum + (panel.remaining >= minReusableOffcut ? panel.remaining : 0),
    0
  );
  const nonReusableRemaining = panels.reduce(
    (sum, panel) =>
      sum +
      (panel.remaining > 0 && panel.remaining < minReusableOffcut
        ? panel.remaining
        : 0),
    0
  );

  return (
    <main
      style={{
        padding: 24,
        fontFamily: "Arial, sans-serif",
        background: "#f8fafc",
        minHeight: "100vh",
        color: "#111827",
      }}
    >
      <div
        style={{
          maxWidth: 1600,
          margin: "0 auto",
        }}
      >
        <h1 style={{ fontSize: 30, marginBottom: 8 }}>
          Calcul panneaux marches
        </h1>
        <p style={{ marginBottom: 24, color: "#6b7280" }}>
          Optimisation des panneaux avec calcul des chutes réutilisables
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "380px 1fr",
            gap: 24,
            alignItems: "start",
          }}
        >
          <div
            style={{
              background: "white",
              padding: 18,
              borderRadius: 18,
              border: "1px solid #e5e7eb",
              position: "sticky",
              top: 20,
            }}
          >
            <h2 style={{ fontSize: 22, marginBottom: 14 }}>Paramètres</h2>

            <div style={{ marginBottom: 14 }}>
              <p style={{ marginBottom: 6, fontWeight: 700 }}>Nom du chantier</p>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                style={{
                  width: "100%",
                  padding: 10,
                  borderRadius: 10,
                  border: "1px solid #d1d5db",
                  fontSize: 16,
                }}
              />
            </div>

            <div style={{ display: "grid", gap: 12, marginBottom: 16 }}>
              <div>
                <p style={{ marginBottom: 6, fontWeight: 700 }}>
                  Largeur panneau (mm)
                </p>
                <input
                  type="number"
                  value={panelWidth}
                  onChange={(e) => setPanelWidth(Number(e.target.value))}
                  style={{
                    width: "100%",
                    padding: 10,
                    borderRadius: 10,
                    border: "1px solid #d1d5db",
                    fontSize: 16,
                  }}
                />
              </div>

              <div>
                <p style={{ marginBottom: 6, fontWeight: 700 }}>
                  Longueur panneau (mm)
                </p>
                <input
                  type="number"
                  value={panelLength}
                  onChange={(e) => setPanelLength(Number(e.target.value))}
                  style={{
                    width: "100%",
                    padding: 10,
                    borderRadius: 10,
                    border: "1px solid #d1d5db",
                    fontSize: 16,
                  }}
                />
              </div>

              <div>
                <p style={{ marginBottom: 6, fontWeight: 700 }}>
                  Marge automatique (mm)
                </p>
                <input
                  type="number"
                  value={margin}
                  onChange={(e) => setMargin(Number(e.target.value))}
                  style={{
                    width: "100%",
                    padding: 10,
                    borderRadius: 10,
                    border: "1px solid #d1d5db",
                    fontSize: 16,
                  }}
                />
              </div>

              <div>
                <p style={{ marginBottom: 6, fontWeight: 700 }}>
                  Chute minimum réutilisable (mm)
                </p>
                <input
                  type="number"
                  value={minReusableOffcut}
                  onChange={(e) => setMinReusableOffcut(Number(e.target.value))}
                  style={{
                    width: "100%",
                    padding: 10,
                    borderRadius: 10,
                    border: "1px solid #d1d5db",
                    fontSize: 16,
                  }}
                />
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontWeight: 700,
                  marginTop: 4,
                }}
              >
                <input
                  type="checkbox"
                  checked={optimize}
                  onChange={(e) => setOptimize(e.target.checked)}
                />
                Optimiser pour réduire les chutes
              </label>
            </div>

            <div style={{ marginBottom: 12 }}>
              <p style={{ marginBottom: 8, fontWeight: 700 }}>
                Profondeurs des marches (mm)
              </p>
              <textarea
                value={depthText}
                onChange={(e) => setDepthText(e.target.value)}
                rows={14}
                style={{
                  width: "100%",
                  padding: 12,
                  borderRadius: 12,
                  border: "1px solid #d1d5db",
                  fontSize: 16,
                  resize: "vertical",
                }}
              />
            </div>

            <div
              style={{
                marginTop: 18,
                padding: 14,
                background: "#f9fafb",
                borderRadius: 14,
                border: "1px solid #e5e7eb",
                fontSize: 14,
                lineHeight: 1.9,
              }}
            >
              <div>
                <strong>Nombre de marches :</strong> {pieces.length}
              </div>
              <div>
                <strong>Nombre de panneaux :</strong> {panels.length}
              </div>
              <div>
                <strong>Chute totale :</strong> {totalRemaining} mm
              </div>
              <div>
                <strong>Chute réutilisable :</strong> {reusableRemaining} mm
              </div>
              <div>
                <strong>Petite chute non réutilisable :</strong>{" "}
                {nonReusableRemaining} mm
              </div>
            </div>

            <button
              onClick={() =>
                exportAllSvgs(panels, panelWidth, panelLength, projectName)
              }
              style={{
                marginTop: 16,
                width: "100%",
                padding: "12px 14px",
                borderRadius: 12,
                border: "none",
                background: "#111827",
                color: "white",
                cursor: "pointer",
                fontSize: 15,
                fontWeight: 700,
              }}
            >
              Exporter tous les SVG
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {panels.length === 0 && (
              <div
                style={{
                  background: "white",
                  padding: 20,
                  borderRadius: 18,
                  border: "1px solid #e5e7eb",
                }}
              >
                Aucune marche saisie.
              </div>
            )}

            {panels.map((panel) => {
              const previewWidth = panelWidth * PREVIEW_SCALE;
              const previewHeight = panelLength * PREVIEW_SCALE;
              const isReusable =
                panel.remaining >= minReusableOffcut || panel.remaining === 0;

              return (
                <div
                  key={panel.id}
                  style={{
                    background: "white",
                    padding: 18,
                    borderRadius: 18,
                    border: "1px solid #e5e7eb",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 14,
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <h2 style={{ fontSize: 22, margin: 0 }}>
                      Panneau {panel.id}
                    </h2>

                    <button
                      onClick={() =>
                        downloadSvg(
                          `${projectName || "chantier"}-panneau-${panel.id}.svg`,
                          buildSvg(panel, panelWidth, panelLength)
                        )
                      }
                      style={{
                        padding: "10px 14px",
                        borderRadius: 10,
                        border: "1px solid #d1d5db",
                        background: "#fff",
                        cursor: "pointer",
                        fontWeight: 700,
                      }}
                    >
                      Export SVG
                    </button>
                  </div>

                  <div
                    style={{
                      marginBottom: 16,
                      fontSize: 14,
                      lineHeight: 1.8,
                      background: "#f9fafb",
                      border: "1px solid #e5e7eb",
                      borderRadius: 12,
                      padding: 12,
                    }}
                  >
                    <div>
                      <strong>Dimensions panneau :</strong> {panelWidth} x{" "}
                      {panelLength} mm
                    </div>
                    <div>
                      <strong>Utilisé :</strong> {panel.used} mm
                    </div>
                    <div>
                      <strong>Chute :</strong> {panel.remaining} mm{" "}
                      <span
                        style={{
                          color:
                            panel.remaining === 0
                              ? "#2563eb"
                              : isReusable
                              ? "#15803d"
                              : "#dc2626",
                          fontWeight: 700,
                        }}
                      >
                        {panel.remaining === 0
                          ? "(plein)"
                          : isReusable
                          ? "(réutilisable)"
                          : "(non réutilisable)"}
                      </span>
                    </div>
                  </div>

                  <div style={{ marginBottom: 16 }}>
                    {panel.pieces.map((piece) => (
                      <div
                        key={piece.id}
                        style={{
                          padding: "10px 12px",
                          border: "1px solid #ececec",
                          borderRadius: 10,
                          marginBottom: 8,
                          background: "#ffffff",
                        }}
                      >
                        <strong>Marche {piece.id}</strong> : {panelWidth} x{" "}
                        {piece.finalDepth} mm{" "}
                        <span style={{ color: "#6b7280" }}>
                          (saisie {piece.raw} + marge {margin})
                        </span>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      overflowX: "auto",
                      border: "1px solid #e5e7eb",
                      borderRadius: 14,
                      padding: 12,
                      background: "#fff",
                    }}
                  >
                    <svg
                      width={Math.max(360, previewWidth + 40)}
                      height={previewHeight + 70}
                      viewBox={`0 0 ${previewWidth + 40} ${previewHeight + 70}`}
                    >
                      <text x="20" y="22" fontSize="18" fontWeight="700">
                        Panneau {panel.id}
                      </text>

                      <rect
                        x="20"
                        y="38"
                        width={previewWidth}
                        height={previewHeight}
                        fill="none"
                        stroke="black"
                        strokeWidth="2"
                      />

                      {panel.pieces.map((piece) => {
                        const y = 38 + (piece.start ?? 0) * PREVIEW_SCALE;
                        const h = piece.finalDepth * PREVIEW_SCALE;

                        return (
                          <g key={piece.id}>
                            <rect
                              x="20"
                              y={y}
                              width={previewWidth}
                              height={h}
                              fill="white"
                              stroke="black"
                              strokeWidth="1.2"
                            />
                            <text
                              x="28"
                              y={y + 18}
                              fontSize="12"
                              fontWeight="700"
                            >
                              Marche {piece.id}
                            </text>
                            <text x="28" y={y + 34} fontSize="10">
                              {piece.raw} + {margin} = {piece.finalDepth} mm
                            </text>
                          </g>
                        );
                      })}

                      {panel.remaining > 0 && (
                        <g>
                          <rect
                            x="20"
                            y={38 + panel.used * PREVIEW_SCALE}
                            width={previewWidth}
                            height={panel.remaining * PREVIEW_SCALE}
                            fill={isReusable ? "#ecfdf5" : "#fef2f2"}
                            stroke={isReusable ? "#15803d" : "#dc2626"}
                            strokeDasharray="5 5"
                          />
                          <text
                            x="28"
                            y={Math.min(
                              38 + panel.used * PREVIEW_SCALE + 18,
                              38 + previewHeight - 8
                            )}
                            fontSize="10"
                            fill={isReusable ? "#15803d" : "#dc2626"}
                          >
                            Chute : {panel.remaining} mm
                          </text>
                        </g>
                      )}
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}