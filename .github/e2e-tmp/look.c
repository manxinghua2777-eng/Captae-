// look [0|1]：读 / 换系统外观（1 = 深色）
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
int main(int c, char **v) {
  void *h = dlopen("/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight", RTLD_LAZY);
  int (*get)(void) = dlsym(h, "SLSGetAppearanceThemeLegacy");
  void (*set)(int) = dlsym(h, "SLSSetAppearanceThemeLegacy");
  if (!get || !set) return 2;
  if (c > 1) set(atoi(v[1]));
  printf("%d\n", get());
}
