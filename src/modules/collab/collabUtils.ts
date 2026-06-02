import * as Crypto from 'expo-crypto';
import { SpecializedRole, ROLE_DISPLAY_NAMES, ROLE_STEP_MAP } from './collabConstants';

export function generateCollabId(): string {
  return Crypto.randomUUID();
}

export function roleDisplayName(role: SpecializedRole): string {
  if (!role) return 'Sin rol';
  return ROLE_DISPLAY_NAMES[role] || role;
}

export function formatUserWithRole(name: string, role: SpecializedRole): string {
  if (!role) return name;
  return `${name} (${roleDisplayName(role)})`;
}

export function autoAssignMissingRoles(
  peers: any[],
  masterId: string,
  masterName: string,
  masterBaseRole: SpecializedRole,
  explicitDraftRoles?: Record<string, string | null>
): { roleLocks: Record<string, any>; updatedPeers: any[]; masterNewRole: SpecializedRole } {
  const allMembers = [{ id: masterId, name: masterName }, ...peers];
  
  let draftRoles: Record<string, string | null> = {
    georreferencial: null,
    dasometrico: null,
    fitosanitario: null,
  };

  if (explicitDraftRoles) {
    draftRoles = { ...draftRoles, ...explicitDraftRoles };
  } else {
    peers.forEach(p => {
      if (p.specializedRole) draftRoles[p.specializedRole] = p.id;
    });
    if (masterBaseRole) {
      draftRoles[masterBaseRole] = masterId;
    }
  }

  const memberSteps: Record<string, { role: SpecializedRole, steps: number[] }> = {};

  Object.entries(draftRoles).forEach(([role, memberId]) => {
    if (!memberId) return;
    const r = role as NonNullable<SpecializedRole>;
    if (!memberSteps[memberId]) {
      memberSteps[memberId] = { role: r, steps: [] };
    }
    memberSteps[memberId].steps.push(...ROLE_STEP_MAP[r]);
  });

  const allAssignedRoles = Object.keys(draftRoles).filter(k => draftRoles[k as NonNullable<SpecializedRole>] !== null) as NonNullable<SpecializedRole>[];
  const missingRoles: NonNullable<SpecializedRole>[] = ['georreferencial', 'dasometrico', 'fitosanitario'].filter(r => !allAssignedRoles.includes(r as any)) as any;

  missingRoles.forEach(missingRole => {
    let targetMemberId: string | null = null;
    if (missingRole === 'dasometrico') {
      targetMemberId = draftRoles['georreferencial'] || draftRoles['fitosanitario'];
    } else if (missingRole === 'fitosanitario') {
      targetMemberId = draftRoles['dasometrico'] || draftRoles['georreferencial'];
    } else if (missingRole === 'georreferencial') {
      targetMemberId = draftRoles['dasometrico'] || draftRoles['fitosanitario'];
    }

    if (targetMemberId && memberSteps[targetMemberId]) {
      memberSteps[targetMemberId].steps.push(...ROLE_STEP_MAP[missingRole]);
    }
  });

  const roleLocks: Record<string, any> = {};
  const updatedPeers = peers.map(p => ({ ...p, specializedRole: null as SpecializedRole }));
  let myNewRole: SpecializedRole = null;

  Object.entries(memberSteps).forEach(([memberId, data]) => {
    const memberName = allMembers.find(m => m.id === memberId)?.name || memberId;
    data.steps.forEach(stepIdx => {
      roleLocks[`step-${stepIdx}`] = { lockedBy: memberName, role: data.role };
    });

    if (memberId === masterId) {
      myNewRole = data.role;
    } else {
      const peerToUpdate = updatedPeers.find(p => p.id === memberId);
      if (peerToUpdate) peerToUpdate.specializedRole = data.role;
    }
  });

  return { roleLocks, updatedPeers, masterNewRole: myNewRole };
}
