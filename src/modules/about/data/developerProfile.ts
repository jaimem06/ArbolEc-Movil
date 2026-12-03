export const developerProfile = {
  name: 'David Mendoza',
  role: 'Desarrollador móvil y tesista',
  education: 'Estudiante de Ingeniería en Ciencias de la Computación',
  introduction:
    'Soy David, desarrollador móvil y tesista de ArbolEC Movil. Esta aplicación nace de mi trabajo de tesis, que une la computación con la conservación forestal y los servicios ecosistémicos urbanos en Ecuador.',
  thesis:
    'Desarrollo de un prototipo móvil offline-first con sincronización P2P para la conservación forestal y servicios ecosistémicos urbanos en Ecuador',
  githubLabel: 'github.com/jaimem06',
  githubUrl: 'https://github.com/jaimem06',
  portrait: require('@assets/me.jpg'),
} as const;

/** Solo nombre y cargo públicos: sin correos ni teléfonos. */
export const projectTeam = [
  { name: 'Andrés Armijos', role: 'Director' },
  { name: 'Darwin Pucha', role: 'Investigador principal' },
  { name: 'Wilman Chamba', role: 'Investigador' },
  { name: 'Johnny González', role: 'Ingeniero de Software, Técnico de Investigación UNL' },
] as const;

export const TEAM_PAGE_URL = 'https://arbolec.unl.edu.ec/equipo';
