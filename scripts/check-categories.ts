import { db } from '../src/modules/database/config';
import { tb_tipo_categoria } from '../src/db/schema/categorias';

async function checkCategories() {
  try {
    const categories = await db.select().from(tb_tipo_categoria);
    console.log('Categories:', JSON.stringify(categories, null, 2));
  } catch (error) {
    console.error('Error:', error);
  }
}

checkCategories();
