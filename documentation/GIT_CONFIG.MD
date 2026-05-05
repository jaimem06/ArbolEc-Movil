# Configuración de Repositorios Duales - Árbol Ec

Este documento detalla los pasos para configurar y mantener la sincronización entre el repositorio personal y el de la organización.

## 1. Configuración Inicial (Un solo comando de subida)

Ejecuta estos comandos en la terminal para que `git push origin` envíe el código a ambos repositorios simultáneamente:

```bash
# Definir la URL de descarga (fetch) al principal
git remote set-url origin [https://github.com/jaimem06/ArbolEc-Movil.git](https://github.com/jaimem06/ArbolEc-Movil.git)

# Configurar URLs de subida (push)
git remote set-url --add --push origin [https://github.com/jaimem06/ArbolEc-Movil.git](https://github.com/jaimem06/ArbolEc-Movil.git)
git remote set-url --add --push origin [https://github.com/Computacion-UNL/ArbolEc-Movil.git](https://github.com/Computacion-UNL/ArbolEc-Movil.git)