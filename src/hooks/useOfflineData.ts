import { useState, useEffect, useCallback, useRef } from 'react';
import { TreesRepo, TreeDetailsRepo, CatalogsRepo } from '../repositories';
import type { Tree, TreeDetail, Family, Specie, Parish, CommonName, Site } from '../db/types';

/**
 * Hook for reactive tree data queries
 */
export function useTrees() {
  const [trees, setTrees] = useState<Tree[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await TreesRepo.findAll();
      setTrees(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to load trees'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const createTree = useCallback(async (treeData: Omit<Tree, 'updatedAt'>) => {
    try {
      const newTree = await TreesRepo.create(treeData);
      await refresh(); // Refresh the list
      return newTree;
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to create tree'));
      throw err;
    }
  }, [refresh]);

  const updateTree = useCallback(async (tree: Tree) => {
    try {
      await TreesRepo.upsert(tree);
      await refresh(); // Refresh the list
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to update tree'));
      throw err;
    }
  }, [refresh]);

  const deleteTree = useCallback(async (id: string) => {
    try {
      await TreesRepo.softDelete(id);
      await refresh(); // Refresh the list
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to delete tree'));
      throw err;
    }
  }, [refresh]);

  return {
    trees,
    isLoading,
    error,
    refresh,
    createTree,
    updateTree,
    deleteTree
  };
}

/**
 * Hook for a single tree by ID
 */
export function useTree(id: string | null) {
  const [tree, setTree] = useState<Tree | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!id) {
      setTree(null);
      setIsLoading(false);
      return;
    }

    const loadTree = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const data = await TreesRepo.findById(id);
        setTree(data);
      } catch (err) {
        setError(err instanceof Error ? err : new Error('Failed to load tree'));
      } finally {
        setIsLoading(false);
      }
    };

    loadTree();
  }, [id]);

  return { tree, isLoading, error };
}

/**
 * Hook for tree details by ID
 */
export function useTreeDetail(id: string | null) {
  const [detail, setDetail] = useState<TreeDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!id) {
      setDetail(null);
      setIsLoading(false);
      return;
    }

    const loadDetail = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const data = await TreeDetailsRepo.findById(id);
        setDetail(data);
      } catch (err) {
        setError(err instanceof Error ? err : new Error('Failed to load tree detail'));
      } finally {
        setIsLoading(false);
      }
    };

    loadDetail();
  }, [id]);

  const updateDetail = useCallback(async (updates: Partial<Pick<TreeDetail, 'species' | 'height' | 'notes'>>) => {
    if (!id) return;
    
    try {
      await TreeDetailsRepo.updateDetail(id, updates);
      // Reload the detail
      const updatedDetail = await TreeDetailsRepo.findById(id);
      setDetail(updatedDetail);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to update tree detail'));
      throw err;
    }
  }, [id]);

  return { detail, isLoading, error, updateDetail };
}

/**
 * Hook for catalog data (families, species, etc.)
 */
export function useCatalogs() {
  const [families, setFamilies] = useState<Family[]>([]);
  const [species, setSpecies] = useState<Specie[]>([]);
  const [parishes, setParishes] = useState<Parish[]>([]);
  const [commonNames, setCommonNames] = useState<CommonName[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const loadCatalogs = async () => {
      try {
        setIsLoading(true);
        setError(null);
        
        const [familiesData, speciesData, parishesData, commonNamesData, sitesData] = await Promise.all([
          CatalogsRepo.getFamilies(),
          CatalogsRepo.getSpecies(),
          CatalogsRepo.getParishes(),
          CatalogsRepo.getCommonNames(),
          CatalogsRepo.getSites()
        ]);

        setFamilies(familiesData);
        setSpecies(speciesData);
        setParishes(parishesData);
        setCommonNames(commonNamesData);
        setSites(sitesData);
      } catch (err) {
        setError(err instanceof Error ? err : new Error('Failed to load catalogs'));
      } finally {
        setIsLoading(false);
      }
    };

    loadCatalogs();
  }, []);

  // Helper functions to get filtered data
  const getSpeciesByFamily = useCallback((familyId: number) => {
    return species.filter(s => s.familyId === familyId);
  }, [species]);

  const getCommonNamesBySpecie = useCallback((specieId: number) => {
    return commonNames.filter(cn => cn.specieId === specieId);
  }, [commonNames]);

  const getSitesByParish = useCallback((parishId: number) => {
    return sites.filter(s => s.parishId === parishId);
  }, [sites]);

  const getSitesByType = useCallback((siteType: string) => {
    return sites.filter(s => s.type === siteType);
  }, [sites]);

  return {
    families,
    species,
    parishes,
    commonNames,
    sites,
    isLoading,
    error,
    getSpeciesByFamily,
    getCommonNamesBySpecie,
    getSitesByParish,
    getSitesByType
  };
}

/**
 * Hook for tree search functionality
 */
export function useTreeSearch() {
  const [searchResults, setSearchResults] = useState<Tree[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const searchByCode = useCallback(async (pattern: string) => {
    if (!pattern.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      setIsSearching(true);
      const results = await TreesRepo.searchByCode(pattern);
      setSearchResults(results);
    } catch (error) {
      console.error('[useTreeSearch] Search failed:', error);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }, []);

  const findByCode = useCallback(async (code: string) => {
    try {
      return await TreesRepo.findByCode(code);
    } catch (error) {
      console.error('[useTreeSearch] Find by code failed:', error);
      return null;
    }
  }, []);

  const clearResults = useCallback(() => {
    setSearchResults([]);
  }, []);

  return {
    searchResults,
    isSearching,
    searchByCode,
    findByCode,
    clearResults
  };
}