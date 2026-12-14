package com.seedjido.golemlab.mixin;

import com.seedjido.golemlab.Recorder;

import net.minecraft.core.BlockPos;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.LivingEntity;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(LivingEntity.class)
public abstract class LivingEntityMixin {
	@Inject(method = "startSleeping", at = @At("RETURN"))
	private void golemlab$sleep(BlockPos pos, CallbackInfoReturnable<Boolean> cir) {
		if (cir.getReturnValueZ()) Recorder.sleep((LivingEntity) (Object) this, "sleep");
	}

	@Inject(method = "stopSleeping", at = @At("HEAD"))
	private void golemlab$wake(CallbackInfo ci) {
		if (((LivingEntity) (Object) this).isSleeping()) Recorder.sleep((LivingEntity) (Object) this, "wake");
	}

	@Inject(method = "die", at = @At("HEAD"))
	private void golemlab$die(DamageSource source, CallbackInfo ci) {
		Recorder.died((LivingEntity) (Object) this, source);
	}
}
