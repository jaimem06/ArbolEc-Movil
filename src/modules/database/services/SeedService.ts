import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';
import { useSQLiteContext } from 'expo-sqlite';

export const useDatabaseSeeder = () => {
  const db = useSQLiteContext();

  const seedDatabase = async () => {
    try {
      console.log('Iniciando carga de datos...');

      // 1. Verificar si la tabla ya tiene datos (opcional, para no duplicar)
      const result = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM tb_arbol');
      if (result && result.count > 0) {
        console.log('La base de datos ya contiene datos. Saltando seed.');
        return;
      }

      // 2. Cargar el archivo SQL desde assets
      // Asegúrate de que 'data_sqlite.sql' esté en tu carpeta assets/
      const sqlAsset = Asset.fromModule(require('../../../assets/bd/data_sqlite.sql'));
      await sqlAsset.downloadAsync();

      if (!sqlAsset.localUri) {
        throw new Error('No se pudo descargar el archivo SQL localmente.');
      }

      // 3. Leer el contenido del archivo
      const sqlContent = await FileSystem.readAsStringAsync(sqlAsset.localUri);

      // 4. Ejecutar las sentencias SQL
      // Dividimos por punto y coma para ejecutar sentencia por sentencia si es muy largo,
      // o usamos execAsync si el driver lo soporta en bloque.
      await db.execAsync(sqlContent);

      console.log('Datos insertados correctamente en SQLite.');
    } catch (error) {
      console.error('Error al sembrar la base de datos:', error);
    }
  };

  return { seedDatabase };
};