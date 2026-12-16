set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
for n in $(cls LivingEntity); do echo "=== baseTick"; javap -c -p -constants -cp "$J" "$n" | awk '/ void baseTick\(/{p=1} p{print} p&&/^$/{p=0}' | sed -n '1,400p' | grep -E "^ +[0-9]+: (invoke|getstatic|if|goto|ldc|iconst)" | sed -n '30,120p'; done
for n in $(cls EntityFluidInteraction); do echo "=== EFI"; javap -p -cp "$J" "$n"; javap -c -p -cp "$J" "$n" | awk '/ isEyeInFluid\(|updateFluidOnEyes|update\(/{p=1} p{print} p&&/^$/{p=0}' | grep -E "Method|Field|ldc|const|if" | head -60; done
for n in $(cls Ravager); do echo "=== RAV"; javap -c -p -constants -cp "$J" "$n" | grep -iE "passenger|attachment|ridingOffset|ldc.*float|ldc.*double" | head -20; done
for n in $(cls Entity); do echo "=== ENT updateFluidOnEyes"; javap -c -p -cp "$J" "$n" | awk '/updateFluidOnEyes\(|updateInWaterStateAndDoFluidPushing\(/{p=1} p{print} p&&/^$/{p=0}' | grep -E "Method|Field|ldc|const|if" | head -60; done
echo "=== DONE"
