"use client";
import { useEffect, useRef } from "react";
import { Check, Image as ImageIcon, Shuffle, X } from "lucide-react";
import { NORDIC_SCENES, sceneImageUrl, type NordicScene } from "../lib/scenes";

type Props = {
  selectedId: string;
  activeScene: NordicScene;
  onSelect: (id: string) => void;
  onClose: () => void;
};

export default function ScenePicker({ selectedId, activeScene, onSelect, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialogRef.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog scene-dialog"
      aria-labelledby="scene-picker-heading"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <header className="dialog-head sheet-head">
        <div>
          <h2 id="scene-picker-heading" className="inline-title">
            <ImageIcon size={18} />
            北欧实景背景
          </h2>
          <p className="dialog-sub">6 张 Pexels 北欧实景，离线可用，随时切换工作心境</p>
        </div>
        <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>
          <X size={20} />
        </button>
      </header>

      <div className="sheet-body">
        <button
          type="button"
          className={`scene-auto-row${selectedId === "auto" ? " is-active" : ""}`}
          aria-pressed={selectedId === "auto"}
          onClick={() => onSelect("auto")}
        >
          <span className="scene-auto-icon">
            <Shuffle size={16} />
          </span>
          <span className="scene-auto-copy">
            <strong>每日自动轮换</strong>
            <small>每天清晨自动切换一幅北欧风景（当前：{activeScene.name}）</small>
          </span>
          {selectedId === "auto" && <Check size={16} className="scene-check" />}
        </button>

        <div className="scene-grid" role="group" aria-label="选择北欧背景图">
          {NORDIC_SCENES.map((scene) => {
            const isSelected = selectedId === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                className={`scene-card${isSelected ? " is-selected" : ""}`}
                aria-pressed={isSelected}
                onClick={() => onSelect(scene.id)}
              >
                <div className="scene-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sceneImageUrl(scene)}
                    alt={`${scene.name} ${scene.location}`}
                    width={320}
                    height={200}
                    style={{ objectPosition: scene.objectPosition }}
                    decoding="async"
                  />
                  {isSelected && (
                    <span className="scene-thumb-badge" aria-label="当前使用">
                      <Check size={14} />
                    </span>
                  )}
                </div>
                <div className="scene-card-info">
                  <strong>{scene.name}</strong>
                  <small>{scene.photographer}</small>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <footer className="sheet-foot">
        <button type="button" className="primary small-btn" onClick={onClose}>
          完成
        </button>
      </footer>
    </dialog>
  );
}
