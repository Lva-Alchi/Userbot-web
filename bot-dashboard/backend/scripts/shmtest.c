#include <stdio.h>
#include <sys/mman.h>
#include <sys/ipc.h>
#include <sys/shm.h>
#include <string.h>
#include <errno.h>

int main(void) {
  void *p = mmap(NULL, 4096, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
  if (p == MAP_FAILED) {
    printf("mmap failed: %s\n", strerror(errno));
  } else {
    printf("mmap ok: %p\n", p);
    munmap(p, 4096);
  }
  int id = shmget(IPC_PRIVATE, 4096, 0600);
  if (id < 0) {
    printf("shmget failed: %s\n", strerror(errno));
  } else {
    printf("shmget ok: %d\n", id);
    shmctl(id, IPC_RMID, NULL);
  }
  return 0;
}
