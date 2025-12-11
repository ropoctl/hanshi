#include "sqlite3ext.h"
SQLITE_EXTENSION_INIT1
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/time.h>

// Default Epoch (Twitter Epoch): 2010-11-04 01:42:54.657 UTC
#define DEFAULT_EPOCH 1288834974657ULL

static struct {
  unsigned long long last_timestamp;
  unsigned int sequence;
  unsigned long long epoch;
  int epoch_loaded;
  pthread_mutex_t lock;
} esid_state = {0, 0, DEFAULT_EPOCH, 0, PTHREAD_MUTEX_INITIALIZER};

static unsigned long long current_time_ms() {
  struct timeval tv;
  gettimeofday(&tv, NULL);
  return (unsigned long long)(tv.tv_sec) * 1000 +
         (unsigned long long)(tv.tv_usec) / 1000;
}

static void load_epoch(sqlite3_context *context) {
  if (esid_state.epoch_loaded)
    return;

  sqlite3 *db = sqlite3_context_db_handle(context);
  sqlite3_stmt *stmt;
  const char *sql = "SELECT value FROM _esid_config WHERE key = 'epoch'";

  if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK) {
    if (sqlite3_step(stmt) == SQLITE_ROW) {
      esid_state.epoch = sqlite3_column_int64(stmt, 0);
    }
    sqlite3_finalize(stmt);
  }
  // Even if we fail (table doesn't exist), we mark as loaded to avoid retrying
  // every time If the user creates the table later, they might need to reload
  // the extension or we could be smarter, but for now lazy-load once is safe
  // and performant.
  esid_state.epoch_loaded = 1;
}

static void esid_func(sqlite3_context *context, int argc,
                      sqlite3_value **argv) {
  pthread_mutex_lock(&esid_state.lock);

  load_epoch(context);

  unsigned long long timestamp = current_time_ms();

  // Validate system clock hasn't moved backwards
  if (timestamp < esid_state.last_timestamp) {
    // Clock moved backwards, refuse to generate id
    pthread_mutex_unlock(&esid_state.lock);
    sqlite3_result_error(context,
                         "Clock moved backwards. Refusing to generate id for "
                         "milliseconds",
                         -1);
    return;
  }

  if (timestamp == esid_state.last_timestamp) {
    esid_state.sequence = (esid_state.sequence + 1) & 0x3FFFFF; // 22 bits
    if (esid_state.sequence == 0) {
      // Sequence overflow, wait for next millisecond
      while (timestamp <= esid_state.last_timestamp) {
        timestamp = current_time_ms();
      }
    }
  } else {
    esid_state.sequence = 0;
  }

  esid_state.last_timestamp = timestamp;

  unsigned long long id =
      ((timestamp - esid_state.epoch) << 22) | esid_state.sequence;

  pthread_mutex_unlock(&esid_state.lock);

  sqlite3_result_int64(context, (sqlite3_int64)id);
}

#ifdef _WIN32
__declspec(dllexport)
#endif
    int sqlite3_esid_init(sqlite3 *db, char **pzErrMsg,
                          const sqlite3_api_routines *pApi) {
  int rc = SQLITE_OK;
  SQLITE_EXTENSION_INIT2(pApi);

  rc = sqlite3_create_function(db, "esid", 0, SQLITE_UTF8, 0, esid_func, 0, 0);

  return rc;
}
