import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';
import { useSQLiteContext } from 'expo-sqlite';

export const useDatabaseSeeder = () => {
  const db = useSQLiteContext();

  const seedDatabase = async () => {
    try {
      const result = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM tb_arbol');
      if (result && result.count > 0) {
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

      await db.execAsync(sqlContent);
    } catch (error) {
      console.error('Error seeding database:', error);
    }
  };

  return { seedDatabase };
};