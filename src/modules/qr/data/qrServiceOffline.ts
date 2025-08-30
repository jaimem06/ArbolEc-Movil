import { TreesRepo } from '../../../repositories';
import type { Tree } from '../../../db/types';

// Types for compatibility with existing components
interface TreeData {
  id?: string;
  code?: string;
  properties?: { id?: string };
  [key: string]: any;
}

/**
 * Offline-first QR service
 * Replaces AsyncStorage with repository-based data access
 */

/**
 * Extract tree code from QR URL
 * @param qrUrl - The QR URL scanned
 * @returns The tree code or null
 */
export const extractTreeCodeFromUrl = (qrUrl: string): string | null => {
  const match = qrUrl.match(/\/tree\/([^/?]+)/);
  return match ? match[1] : null;
};

/**
 * Find tree by code using repository
 * @param code - Tree code
 * @returns Tree data with ID or null
 */
export const findTreeByCode = async (code: string): Promise<TreeData | null> => {
  try {
    const tree = await TreesRepo.findByCode(code);
    
    if (!tree) {
      return null;
    }

    // Convert Tree to TreeData format for compatibility
    const treeData: TreeData = {
      id: tree.id,
      code: tree.code,
      lat: tree.lat,
      lng: tree.lng,
      treeVerified: tree.treeVerified,
      updatedAt: tree.updatedAt,
      properties: {
        id: tree.id
      }
    };

    return treeData;
  } catch (error) {
    console.error('[QRService] Failed to find tree by code:', error);
    return null;
  }
};

/**
 * Process QR code and find the tree
 * @param qrUrl - URL from QR code
 * @returns Tree data or null
 */
export const processQRCode = async (qrUrl: string): Promise<TreeData | null> => {
  const code = extractTreeCodeFromUrl(qrUrl);
  return code ? await findTreeByCode(code) : null;
};

/**
 * Get tree by ID using repository
 * @param id - Tree ID
 * @returns Tree data or null
 */
export const getTreeById = async (id: string): Promise<TreeData | null> => {
  try {
    const tree = await TreesRepo.findById(id);
    
    if (!tree) {
      return null;
    }

    // Convert Tree to TreeData format for compatibility
    const treeData: TreeData = {
      id: tree.id,
      code: tree.code,
      lat: tree.lat,
      lng: tree.lng,
      treeVerified: tree.treeVerified,
      updatedAt: tree.updatedAt,
      properties: {
        id: tree.id
      }
    };

    return treeData;
  } catch (error) {
    console.error('[QRService] Failed to get tree by ID:', error);
    return null;
  }
};

/**
 * Search trees by code pattern
 * @param pattern - Search pattern
 * @returns Array of matching trees
 */
export const searchTreesByCode = async (pattern: string): Promise<TreeData[]> => {
  try {
    const trees = await TreesRepo.searchByCode(pattern);
    
    return trees.map(tree => ({
      id: tree.id,
      code: tree.code,
      lat: tree.lat,
      lng: tree.lng,
      treeVerified: tree.treeVerified,
      updatedAt: tree.updatedAt,
      properties: {
        id: tree.id
      }
    }));
  } catch (error) {
    console.error('[QRService] Failed to search trees:', error);
    return [];
  }
};

/**
 * Get all trees (for compatibility with existing code)
 * @returns Array of all trees
 */
export const getAllTrees = async (): Promise<TreeData[]> => {
  try {
    const trees = await TreesRepo.findAll();
    
    return trees.map(tree => ({
      id: tree.id,
      code: tree.code,
      lat: tree.lat,
      lng: tree.lng,
      treeVerified: tree.treeVerified,
      updatedAt: tree.updatedAt,
      properties: {
        id: tree.id
      }
    }));
  } catch (error) {
    console.error('[QRService] Failed to get all trees:', error);
    return [];
  }
};

/**
 * Update tree verification status
 * @param id - Tree ID
 * @param verified - Verification status
 */
export const updateTreeVerification = async (id: string, verified: boolean): Promise<boolean> => {
  try {
    await TreesRepo.updateVerificationStatus(id, verified);
    return true;
  } catch (error) {
    console.error('[QRService] Failed to update tree verification:', error);
    return false;
  }
};

/**
 * Check if tree data is available offline
 * @returns True if trees are available
 */
export const isTreeDataAvailable = async (): Promise<boolean> => {
  try {
    const count = await TreesRepo.count();
    return count > 0;
  } catch (error) {
    console.error('[QRService] Failed to check tree data availability:', error);
    return false;
  }
};