package com.seedjido.golemlab.mixin;

import com.seedjido.golemlab.RaidStats;

import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.raid.Raider;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(LivingEntity.class)
public abstract class LivingEntityRaidMixin {
	@Inject(method = "die", at = @At("HEAD"))
	private void golemlab$dieHead(DamageSource source, CallbackInfo ci) {
		if ((Object) this instanceof Raider r) RaidStats.dying(r, source);
	}

	@Inject(method = "die", at = @At("RETURN"))
	private void golemlab$dieEnd(DamageSource source, CallbackInfo ci) {
		if ((Object) this instanceof Raider r) RaidStats.died(r);
	}

	@Inject(method = "causeFallDamage", at = @At("HEAD"))
	private void golemlab$fall(double distance, float multiplier, DamageSource source, CallbackInfoReturnable<Boolean> cir) {
		if ((Object) this instanceof Raider r) RaidStats.fallStart(r, distance, multiplier, source);
	}

	@Inject(method = "causeFallDamage", at = @At("RETURN"))
	private void golemlab$fallEnd(double distance, float multiplier, DamageSource source, CallbackInfoReturnable<Boolean> cir) {
		if ((Object) this instanceof Raider r) RaidStats.fallEnd(r);
	}
}
