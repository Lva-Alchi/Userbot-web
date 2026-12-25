#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/ipc.h>
#include <sys/shm.h>
#include <sys/stat.h>

#define MAX_SEGS 512
#define TABLE_PATH "/tmp/shm_seg_table"
#define SEG_DIR "/tmp/shmseg"

typedef struct {
  int used;
  int id;
  key_t key;
  size_t size;
  char fname[64];
} seg_meta_t;

/* Shared table, file-backed so every process sees the same state. */
static seg_meta_t *table = NULL;
static int next_id = 1;

static void table_init(void) {
  if (table) return;
  int fd = open(TABLE_PATH, O_RDWR | O_CREAT, 0600);
  if (fd < 0) return;
  if (ftruncate(fd, sizeof(seg_meta_t) * MAX_SEGS) != 0) { close(fd); return; }
  table = mmap(NULL, sizeof(seg_meta_t) * MAX_SEGS, PROT_READ | PROT_WRITE,
               MAP_SHARED, fd, 0);
  close(fd);
  if (table == MAP_FAILED) { table = NULL; return; }
  int maxid = 0;
  for (int i = 0; i < MAX_SEGS; i++) {
    if (table[i].used && table[i].id > maxid) maxid = table[i].id;
  }
  next_id = maxid + 1;
}

static seg_meta_t *find_by_key(key_t key) {
  if (!table) return NULL;
  for (int i = 0; i < MAX_SEGS; i++)
    if (table[i].used && table[i].key == key) return &table[i];
  return NULL;
}

static seg_meta_t *find_by_id(int id) {
  if (!table) return NULL;
  for (int i = 0; i < MAX_SEGS; i++)
    if (table[i].used && table[i].id == id) return &table[i];
  return NULL;
}

static void dbg(const char *msg, key_t key, size_t size, int id) {
  FILE *f = fopen("/tmp/shm.log", "a");
  if (f) { fprintf(f, "pid=%d %s key=%ld size=%zu -> id=%d\n", (int)getpid(), msg, (long)key, size, id); fclose(f); }
}

int shmget(key_t key, size_t size, int shmflg) {
  (void)shmflg;
  table_init();
  if (!table) { errno = ENOMEM; return -1; }
  seg_meta_t *existing = find_by_key(key);
  if (size == 0) {
    if (existing) { dbg("probe-hit", key, size, existing->id); return existing->id; }
    errno = ENOENT;
    dbg("probe-miss", key, size, -1);
    return -1;
  }
  if (existing) {
    if (existing->size < size) {
      int fd = open(existing->fname, O_RDWR);
      if (fd >= 0) { ftruncate(fd, size); close(fd); existing->size = size; }
    }
    dbg("existing", key, size, existing->id);
    return existing->id;
  }
  for (int i = 0; i < MAX_SEGS; i++) {
    if (!table[i].used) {
      int id = next_id++;
      snprintf(table[i].fname, sizeof(table[i].fname), "%s/%d", SEG_DIR, id);
      int fd = open(table[i].fname, O_RDWR | O_CREAT | O_TRUNC, 0600);
      if (fd < 0) { errno = ENOMEM; dbg("file-fail", key, size, -1); return -1; }
      if (ftruncate(fd, size) != 0) { close(fd); errno = ENOMEM; return -1; }
      void *p = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
      close(fd);
      if (p == MAP_FAILED) { errno = ENOMEM; dbg("mmap-fail", key, size, -1); return -1; }
      table[i].used = 1;
      table[i].id = id;
      table[i].key = key;
      table[i].size = size;
      dbg("new", key, size, id);
      return id;
    }
  }
  errno = ENOSPC;
  dbg("full", key, size, -1);
  return -1;
}

void *shmat(int shmid, const void *shmaddr, int shmflg) {
  (void)shmaddr; (void)shmflg;
  seg_meta_t *s = find_by_id(shmid);
  if (!s) { errno = EINVAL; return (void *)-1; }
  int fd = open(s->fname, O_RDWR);
  if (fd < 0) { errno = EINVAL; return (void *)-1; }
  void *p = mmap(NULL, s->size, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
  close(fd);
  if (p == MAP_FAILED) { errno = ENOMEM; return (void *)-1; }
  return p;
}

int shmdt(const void *shmaddr) {
  (void)shmaddr;
  return 0;
}

int shmctl(int shmid, int cmd, struct shmid_ds *buf) {
  seg_meta_t *s = find_by_id(shmid);
  if (!s) { errno = EINVAL; return -1; }
  if (cmd == IPC_RMID) {
    unlink(s->fname);
    memset(s, 0, sizeof(*s));
    return 0;
  }
  if (cmd == IPC_STAT && buf) {
    memset(buf, 0, sizeof(*buf));
    buf->shm_segsz = s->size;
    buf->shm_nattch = 1;
    return 0;
  }
  return 0;
}
