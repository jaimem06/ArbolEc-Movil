/**
 * Cola en serie: cada tarea empieza cuando terminó la anterior (con éxito o con error).
 * El fallo de una tarea se propaga solo a quien la encoló; no bloquea ni contamina a las siguientes.
 */
export const createSerialQueue = () => {
  let tail: Promise<unknown> = Promise.resolve()

  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task, task)
    tail = run.then(() => undefined, () => undefined)
    return run
  }
}
