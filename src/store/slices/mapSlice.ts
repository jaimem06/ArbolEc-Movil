import { create } from 'zustand';

export type CameraState = {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
};

interface MapStore {
  inventoryCameraState: CameraState | null;
  setInventoryCameraState: (state: CameraState) => void;
}

export const useMapStore = create<MapStore>((set) => ({
  inventoryCameraState: null,
  setInventoryCameraState: (state) => set({ inventoryCameraState: state }),
}));
